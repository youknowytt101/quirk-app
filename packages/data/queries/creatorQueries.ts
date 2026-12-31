/**
 * 首页侧边栏的数据（本版 11-28）：浏览历史 / 下载记录（元素瀑布流，同全部元素分页）、
 * 我的数据（总数 + 区间 + 上一周期 + 每日 + 元素排行 + 合集排行；12-15 起排行跟着区间走、可翻页）。
 * 2026-11-28 用户定不区分创作者 / 收藏家，一套统一口径；query 名 / 路由名保留 creator，改名会让线上老包的持久化文档对不上。
 * 服务端：server/src/graphql/browseSchema.ts（myViewHistory / myDownloadHistory）、creatorSchema.ts（myCreatorStats / myTopElements / myTopClusters）。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { gql } from '../api/graphqlClient';
import { mapElementTile, type ElementTileDto, type ListMetadataDto } from '../api/mappers';
import { MyCreatorStatsDocument, MyDownloadHistoryDocument, MyTopClustersDocument, MyTopElementsDocument, MyViewHistoryDocument } from '../api/documents';
import { CLUSTER_ELEMENT_PAGE_SIZE } from '../models/pageSizes';
import type { FeedElement } from '../models/feed';
import { createListMerger } from './listMergers';
import { useCursorPaginatedQuery } from './useCursorPaginatedQuery';
import { useSessionStore } from '../state/session';

export type ElementHistoryKind = 'views' | 'downloads';

const EMPTY: never[] = [];

// ---- 浏览历史 / 下载记录 ----

type HistoryData = { history?: { items?: ElementTileDto[] | null; meta?: ListMetadataDto | null } | null };

const HISTORY = {
  views: { document: MyViewHistoryDocument, field: 'myViewHistory' },
  downloads: { document: MyDownloadHistoryDocument, field: 'myDownloadHistory' },
} as const;

export function useElementHistory(kind: ElementHistoryKind) {
  const viewerId = useSessionStore((s) => s.user?.id);
  const { document, field } = HISTORY[kind];
  const variables = useMemo(() => ({ viewerId: viewerId ?? '', meta: { pageSize: CLUSTER_ELEMENT_PAGE_SIZE } }), [viewerId]);
  const options = useMemo(
    () => ({
      pageSize: CLUSTER_ELEMENT_PAGE_SIZE,
      getItems: (d: Record<string, HistoryData['history']>) => d[field]?.items ?? (EMPTY as ElementTileDto[]),
      getNextCursor: (d: Record<string, HistoryData['history']>) => d[field]?.meta?.nextPageCursor,
      mergeData: createListMerger<Record<string, HistoryData['history']>>(field),
    }),
    [field],
  );
  const query = useCursorPaginatedQuery<Record<string, HistoryData['history']>, ElementTileDto>(
    document,
    { variables, pause: !viewerId, refetchOnFocus: true },
    options,
  );
  const elements = useMemo(() => query.items.map(mapElementTile), [query.items]);
  return { ...query, elements };
}

// ---- 我的数据（统一口径：上传的元素 + 我的合集） ----

export const CREATOR_METRICS = ['views', 'saves', 'downloads', 'shares', 'comments', 'followers', 'clusters', 'clusterFollows'] as const;
export type CreatorMetricKey = (typeof CREATOR_METRICS)[number];
/** 元素排行能按的（粉丝 / 合集不是元素上的） */
export const TOP_METRICS = ['views', 'saves', 'downloads', 'shares', 'comments'] as const;
export type TopMetricKey = (typeof TOP_METRICS)[number];
/** 合集排行能按的 */
export const CLUSTER_TOP_METRICS = ['follows', 'elements'] as const;
export type ClusterTopMetricKey = (typeof CLUSTER_TOP_METRICS)[number];

export type CreatorTotals = Record<CreatorMetricKey | 'elements', number>;
export type CreatorDay = Record<CreatorMetricKey, number> & { date: string };
/** previous = 紧挨着区间之前同样天数的新增（12-15，环比用） */
export type CreatorStats = { days: number; since: string; totals: CreatorTotals; recent: CreatorTotals; previous: CreatorTotals; daily: CreatorDay[] };
export type CreatorElementStat = Record<TopMetricKey, number> & { element: FeedElement };
export type CreatorClusterStat = Record<ClusterTopMetricKey, number> & { cluster: { id: string; name: string; coverImageUrl: string | null } };

/** 时区偏移（分钟，东八区 = 480），服务端按它切天 */
const utcOffsetMinutes = () => -new Date().getTimezoneOffset();

export function useCreatorStats(days: number) {
  const [stats, setStats] = useState<CreatorStats | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const load = useCallback(() => {
    const id = ++seq.current;
    setLoading(true);
    setError(false);
    gql<{ myCreatorStats: CreatorStats }>(MyCreatorStatsDocument, { days, utcOffsetMinutes: utcOffsetMinutes() })
      .then((d) => {
        if (id !== seq.current) return;
        setStats(d.myCreatorStats);
        setLoading(false);
      })
      .catch(() => {
        if (id !== seq.current) return;
        setError(true);
        setLoading(false);
      });
  }, [days]);
  useEffect(load, [load]);
  return { stats, error, loading, reload: load };
}

const TOP_PAGE_SIZE = 20;

type RankPage<TRaw> = { items: TRaw[]; meta?: { nextPageCursor?: string | null } | null };

/**
 * 排行列表（12-15）：第一页 + 「加载更多」翻页；换排序 / 区间时旧列表留在屏幕上（页面压暗），新的回来再整体替换。
 * 返回的 loading 只管第一页（刷新 / 换条件），loadingMore / moreError 管翻页。
 * 翻页按 offset，两页之间有新数据时可能挪位，合并时按 keyOf 去重；同一时间只有一个翻页请求（ref 锁，连点不会发两次）。
 */
function useRankList<TRaw, TItem>(
  document: string,
  field: string,
  variables: Record<string, unknown> | null,
  mapItem: (raw: TRaw) => TItem,
  keyOf: (item: TItem) => string,
) {
  const [items, setItems] = useState<TItem[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const seq = useRef(0);
  const moreInFlight = useRef(false);

  const fetchPage = useCallback(
    (cursor: string | null) =>
      gql<Record<string, RankPage<TRaw>>>(document, { ...variables, meta: { pageSize: TOP_PAGE_SIZE, ...(cursor ? { pageCursor: cursor } : null) } }),
    [document, variables],
  );

  const load = useCallback(() => {
    if (!variables) return;
    const id = ++seq.current;
    moreInFlight.current = false;
    setLoading(true);
    setLoadingMore(false);
    setMoreError(false);
    setError(false);
    fetchPage(null)
      .then((d) => {
        if (id !== seq.current) return;
        const page = d[field];
        setItems((page?.items ?? []).map((r) => mapItem(r)));
        setNextCursor(page?.meta?.nextPageCursor ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (id !== seq.current) return;
        setError(true);
        setLoading(false);
      });
  }, [field, fetchPage, mapItem, variables]);

  const loadMore = useCallback(() => {
    if (!nextCursor || loading || moreInFlight.current) return;
    const id = seq.current;
    moreInFlight.current = true;
    setLoadingMore(true);
    setMoreError(false);
    fetchPage(nextCursor)
      .then((d) => {
        if (id !== seq.current) return;
        const page = d[field];
        const next = (page?.items ?? []).map((r) => mapItem(r));
        setItems((prev) => {
          const seen = new Set((prev ?? []).map(keyOf));
          return [...(prev ?? []), ...next.filter((it) => !seen.has(keyOf(it)))];
        });
        setNextCursor(page?.meta?.nextPageCursor ?? null);
      })
      .catch(() => {
        if (id === seq.current) setMoreError(true);
      })
      .finally(() => {
        if (id !== seq.current) return;
        moreInFlight.current = false;
        setLoadingMore(false);
      });
  }, [field, fetchPage, keyOf, loading, mapItem, nextCursor]);

  useEffect(load, [load]);
  return { items, error, loading, loadingMore, moreError, hasMore: nextCursor != null, loadMore, reload: load };
}

type TopElementRaw = Record<TopMetricKey, number> & { element: ElementTileDto };
const mapTopElement = (r: TopElementRaw): CreatorElementStat => ({ ...r, element: mapElementTile(r.element) });
const identity = <T>(r: T) => r;
const elementKey = (r: CreatorElementStat) => r.element.id;
const clusterKey = (r: CreatorClusterStat) => r.cluster.id;

/** 我的元素排行：days = 跟着区间走（只列这项 > 0 的） */
export function useTopElements(sort: TopMetricKey, days: number) {
  const viewerId = useSessionStore((s) => s.user?.id);
  const variables = useMemo(
    () => (viewerId ? { sort: sort.toUpperCase(), viewerId, days, utcOffsetMinutes: utcOffsetMinutes() } : null),
    [sort, viewerId, days],
  );
  return useRankList<TopElementRaw, CreatorElementStat>(MyTopElementsDocument, 'myTopElements', variables, mapTopElement, elementKey);
}

/** 我的合集排行：days 同上 */
export function useTopClusters(sort: ClusterTopMetricKey, days: number) {
  const variables = useMemo(() => ({ sort: sort.toUpperCase(), days, utcOffsetMinutes: utcOffsetMinutes() }), [sort, days]);
  return useRankList<CreatorClusterStat, CreatorClusterStat>(MyTopClustersDocument, 'myTopClusters', variables, identity, clusterKey);
}
