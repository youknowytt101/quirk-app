/**
 * Explore 的查询钩子（S4：Explore 领域迁到 urql）。
 *
 * - useExploreCategories（m3221）：Categories({ meta: { pageSize: 50 } })，直接 useQuery，requestPolicy 缺省 cache-and-network；
 *   m3207 标签页里再调时传 cache-only（只读 ExploreScreen 已拉到的那份）
 * - useExploreCategoryElements（m3210）：CategoryElements，pause = !(enabled && categoryId 非空)，createListMerger('categoryElements')
 * 分页钩子缺省 pageSize 20（模块常量），m3207 实传：元素 40。
 * 参考版还有 useExploreFeaturedElements（m3214，Featured 标签的元素）和 useExploreCategorySpotlights（m3211，分类精选合集）；
 * 本版首页没有 Featured 标签、分类页也不放精选合集，这两个没人用，2026-11-18 删掉
 * （m3211 在 2026-11-28 给 Quirk Club「收藏家」页加回过，同日收藏家页去掉，又删了）。
 * useExploreFeaturedClusters（m3213，GetFeaturedSpotlights 精选合集）原来给首页 For You 表头轮播用，
 * 2026-11-28 轮播先搬到收藏家页、收藏家页又去掉后没人用，同日删掉。
 *
 * 和参考版的差异：返回的元素映射成本版页面模型（mapElementTile），参考版是网格自己的映射。
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useQuery, type RequestPolicy } from 'urql';

import type { ExploreCategory, FeedElement } from '..';
import { CategoriesDocument, CategoryElementsDocument, ChannelElementsDocument, ExploreTopicsDocument } from '../api/documents';
import { mapElementTile, type ElementTileDto, type ListMetadataDto } from '../api/mappers';
import { createListMerger } from './listMergers';
import { useCursorPaginatedQuery } from './useCursorPaginatedQuery';
import { useFreshPolicy, useMarkFetched } from './useFreshPolicy';
import { clearCachedChannelData, readCachedChannelData, saveCachedChannelData } from '../state/feedDataCache';
import { useViewerId } from '../state/session';

/** m3210 模块常量 */
const DEFAULT_EXPLORE_PAGE_SIZE = 20;
/** m3221 模块常量 */
const CATEGORIES_PAGE_SIZE = 50;

type CategoriesData = { categories?: { items?: { id: string; name: string; slug: string }[] | null } | null };
type ElementListData<K extends string> = { [P in K]?: { items?: ElementTileDto[] | null; meta?: ListMetadataDto | null } | null };

const CATEGORIES_VARIABLES = { meta: { pageSize: CATEGORIES_PAGE_SIZE } };

/** m3221 useExploreCategories */
export function useExploreCategories(options?: { requestPolicy?: RequestPolicy; pause?: boolean }) {
  const [result] = useQuery<CategoriesData>({
    query: CategoriesDocument,
    variables: CATEGORIES_VARIABLES,
    requestPolicy: options?.requestPolicy ?? 'cache-and-network',
    pause: options?.pause,
  });
  const items = result.data?.categories?.items;
  const categories = useMemo<ExploreCategory[]>(() => (items ?? []).map((c) => ({ key: c.id, name: c.name })), [items]);
  return { categories, loading: result.fetching, error: result.error };
}

// ---- 元素 ----

type CategoryElementsData = ElementListData<'categoryElements'>;

const categoryGetItems = (d: CategoryElementsData) => d.categoryElements?.items ?? [];
const categoryGetNextCursor = (d: CategoryElementsData) => d.categoryElements?.meta?.nextPageCursor;
const categoryMerge = createListMerger<CategoryElementsData>('categoryElements');

function useElementsResult(query: ReturnType<typeof useCursorPaginatedQuery<unknown, ElementTileDto>>) {
  const elements = useMemo(() => query.items.map(mapElementTile), [query.items]);
  return {
    elements,
    loading: query.fetching,
    error: query.error,
    isLoadingInitial: query.isLoadingInitial,
    isFetchingMore: query.isFetchingMore,
    isPullingToRefresh: query.isPullingToRefresh,
    hasNextPage: query.hasNextPage,
    loadMore: query.fetchMore,
    refresh: query.refresh,
  };
}

/** m3210 useExploreCategoryElements */
export function useExploreCategoryElements({
  categoryId,
  enabled = true,
  pageSize = DEFAULT_EXPLORE_PAGE_SIZE,
}: {
  categoryId?: string | null;
  enabled?: boolean;
  pageSize?: number;
}) {
  const active = enabled && categoryId != null && categoryId !== '';
  const variables = useMemo(() => ({ categoryId: categoryId ?? '', meta: { pageSize } }), [categoryId, pageSize]);
  const query = useCursorPaginatedQuery<CategoryElementsData, ElementTileDto>(
    CategoryElementsDocument,
    { variables, pause: !active },
    { pageSize, getItems: categoryGetItems, getNextCursor: categoryGetNextCursor, mergeData: categoryMerge },
  );
  return useElementsResult(query as never);
}

// ---- 搜索页「探索」（2026-12-23） ----

type ExploreTopicsData = { exploreTopics?: { name: string; postCount: number; elements: ElementTileDto[] }[] | null };
/** 一个话题和它的几张配图 */
export type ExploreTopic = { name: string; postCount: number; elements: FeedElement[] };

/** 频道广场里的话题，每个带几张配图（服务端 discovery/trending.ts，每 10 分钟重算） */
export function useExploreTopics() {
  const requestPolicy = useFreshPolicy('exploreTopics');
  const [result, reexecute] = useQuery<ExploreTopicsData>({ query: ExploreTopicsDocument, requestPolicy });
  useMarkFetched('exploreTopics', requestPolicy, result);
  const data = result.data?.exploreTopics;
  const topics = useMemo<ExploreTopic[]>(() => (data ?? []).map((t) => ({ ...t, elements: t.elements.map(mapElementTile) })), [data]);
  const refresh = useCallback(() => reexecute({ requestPolicy: 'network-only' }), [reexecute]);
  return { topics, loaded: data != null, fetching: result.fetching, error: result.error, refresh };
}

// ---- 首页发现页频道（2026-11-29） ----

type ChannelElementsData = ElementListData<'channelElements'>;

const channelGetItems = (d: ChannelElementsData) => d.channelElements?.items ?? [];
const channelGetNextCursor = (d: ChannelElementsData) => d.channelElements?.meta?.nextPageCursor;
const channelMerge = createListMerger<ChannelElementsData>('channelElements');

/** 频道 feed（界面上叫话题；服务端 channelElements：只按自动 #关键词归类，推荐引擎排）。
 *  社区页的「推荐 / 最新」走的是另一个 Document（community/feed/communityFeed 的 CommunityFeedElements，带 sort） */
export function useChannelElements({
  channel,
  enabled = true,
  pageSize = DEFAULT_EXPLORE_PAGE_SIZE,
}: {
  channel?: string | null;
  enabled?: boolean;
  pageSize?: number;
}) {
  const userId = useViewerId();
  const active = enabled && channel != null && channel !== '';
  const cacheable = active && userId != null && userId !== '';
  const variables = useMemo(() => ({ channel: channel ?? '', meta: { pageSize } }), [channel, pageSize]);
  // 刷新和推荐（useForYouFeed）对齐（2026-12-09 用户定）：同一个推荐引擎，下拉取下一页、非空整体替换，不清空不闪骨架；
  // 没有下一页时退回重拉第一页，也不清空（keepDataOnRefresh）。打开先显示上次存的首屏，同时照常请求
  const initialData = useMemo(
    () => (cacheable ? readCachedChannelData<ChannelElementsData>(userId!, channel!) : null),
    // 只在频道 / 账号变时读一次
    [cacheable, userId, channel],
  );
  const query = useCursorPaginatedQuery<ChannelElementsData, ElementTileDto>(
    ChannelElementsDocument,
    { variables, pause: !active },
    {
      pageSize,
      getItems: channelGetItems,
      getNextCursor: channelGetNextCursor,
      mergeData: channelMerge,
      initialData,
      fetchOnMountWithInitialData: true,
      refreshFromNextPage: true,
      keepDataOnRefresh: true,
    },
  );

  // 首屏缓存：不在请求、不在下拉、有条目时每次挂载写一次（同 useForYouFeed）；下拉刷新清掉、允许再写
  const savedRef = useRef(false);
  useEffect(() => {
    if (savedRef.current || !cacheable || query.fetching || query.isPullingToRefresh || query.items.length === 0 || query.data == null) return;
    savedRef.current = true;
    saveCachedChannelData(userId!, channel!, query.data);
  }, [cacheable, query.fetching, query.isPullingToRefresh, query.items, query.data, userId, channel]);
  const { refresh: refreshQuery } = query;
  const refresh = useCallback(() => {
    if (cacheable) clearCachedChannelData(userId!, channel!);
    savedRef.current = false;
    refreshQuery();
  }, [cacheable, userId, channel, refreshQuery]);

  return { ...useElementsResult(query as never), refresh };
}
