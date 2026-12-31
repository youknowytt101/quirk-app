/**
 * 主页领域的查询钩子（S4：profile 迁 urql）。
 *
 * - useUserElements（m3311）：UserPublicElements({ userId, viewerId, meta: { pageSize 40 } }) 经 m2614 分页，
 *   mergeData = createListMerger('userPublicElements')；userId / viewerId 缺一个或 skip 就暂停。
 * - useUserClusters（m3101）：主页合集列表 UserClusters 与合集搜索 SearchUserClusters 两个 m2614 分页（都 40），
 *   有搜索词时用搜索那份（network-only、keepPreviousNonEmptyData）；结果再按 clusterStore 处理：
 *   缺封面时补乐观封面 URL → 去掉已删除的合集 → 置顶（以 pinnedClusterOverrides 为准）排前，置顶之间按 pinRecency 新的在前，其余保持原顺序。
 *   两个 effect：服务端置顶状态与覆盖一致后清覆盖；服务端有封面后清乐观封面。
 *
 * 本版没做的，参考版有：
 * - 两个钩子都在「上传完成 / 新建元素完成」后后台 revalidate（m1738 useLatestCompletedUpload、m1740 useLatestCompletedPendingElementCreate）——
 *   本版没有上传队列 store；
 * - m3101 的选项字段在字节码里显示为 `enable`，但用法是「为真时暂停」（pause = !ownerId || enable，isSearching 要求它为假），
 *   这里按语义命名 skip。
 */
import { useEffect, useMemo } from 'react';

import { SearchUserClustersDocument, UserClustersDocument, UserProfileElementsDocument, UserPublicElementsDocument } from '../api/documents';
import { mapClusterListItem, mapElementTile, type ClusterListItemDto, type ElementTileDto, type ListMetadataDto } from '../api/mappers';
import { createListMerger } from './listMergers';
import { useCursorPaginatedQuery } from './useCursorPaginatedQuery';
import { useClusterStore } from '../state/clusterStore';
import { arrangeUserClusters, coverUrlOf } from './arrangeUserClusters';
import { useViewerId } from '../state/session';

/** m3311 / m3101 _closure0_slot6 */
const USER_ELEMENTS_PAGE_SIZE = 40;
const USER_CLUSTERS_PAGE_SIZE = 40;
/** 原模块常量空数组 */
const EMPTY: never[] = [];

// ---- m3311 useUserElements ----

type UserPublicElementsData = { userPublicElements?: { items?: ElementTileDto[] | null; meta?: ListMetadataDto | null } | null };
/** 原 getUserPublicElementItems */
const getUserPublicElementItems = (d: UserPublicElementsData) => d.userPublicElements?.items ?? (EMPTY as ElementTileDto[]);
/** 原 getUserPublicElementsNextCursor */
const getUserPublicElementsNextCursor = (d: UserPublicElementsData) => d.userPublicElements?.meta?.nextPageCursor;
const mergeUserPublicElements = createListMerger<UserPublicElementsData>('userPublicElements');

/**
 * 主页「作品 / 收藏」（本版，2026-11-22）：origin = POSTS 作者是本人的帖子、ARTICLES 作者是本人的文章（2026-12-22 分开）、SAVED 收藏别人的，走自有 Document UserProfileElements；
 * 不传 = 参考版 UserPublicElements（全部）。
 */
export type ProfileElementOrigin = 'POSTS' | 'ARTICLES' | 'SAVED';

export function useUserElements({ userId, origin, skip = false }: { userId?: string | null; origin?: ProfileElementOrigin; skip?: boolean } = {}) {
  const viewerId = useViewerId();
  const variables = useMemo(
    () => ({ userId: userId ?? '', viewerId: viewerId ?? '', meta: { pageSize: USER_ELEMENTS_PAGE_SIZE }, ...(origin ? { origin } : {}) }),
    [userId, viewerId, origin],
  );
  const query = useCursorPaginatedQuery<UserPublicElementsData, ElementTileDto>(
    origin ? UserProfileElementsDocument : UserPublicElementsDocument,
    { variables, pause: !userId || !viewerId || skip },
    {
      pageSize: USER_ELEMENTS_PAGE_SIZE,
      getItems: getUserPublicElementItems,
      getNextCursor: getUserPublicElementsNextCursor,
      mergeData: mergeUserPublicElements,
    },
  );
  // 原 mapElementTilesToMasonryElements
  const elements = useMemo(() => query.items.map(mapElementTile), [query.items]);
  return {
    elements,
    error: query.error,
    fetchMore: query.fetchMore,
    fetching: query.fetching,
    hasNextPage: query.hasNextPage,
    hasResolvedFirstPage: query.hasResolvedFirstPage,
    isLoadingInitial: query.isLoadingInitial,
    isFetchingMore: query.isFetchingMore,
    refresh: query.refresh,
    revalidate: query.revalidate,
  };
}

// ---- m3101 useUserClusters ----

type UserClustersData = { userClusters?: { items?: ClusterListItemDto[] | null; meta?: ListMetadataDto | null } | null };
type SearchUserClustersData = { searchClusters?: { items?: ClusterListItemDto[] | null; meta?: ListMetadataDto | null } | null };
/** 原 getUserClusterItems / getUserClusterNextCursor / getSearchClusterItems / getSearchClusterNextCursor */
const getUserClusterItems = (d: UserClustersData) => d.userClusters?.items ?? (EMPTY as ClusterListItemDto[]);
const getUserClusterNextCursor = (d: UserClustersData) => d.userClusters?.meta?.nextPageCursor;
const getSearchClusterItems = (d: SearchUserClustersData) => d.searchClusters?.items ?? (EMPTY as ClusterListItemDto[]);
const getSearchClusterNextCursor = (d: SearchUserClustersData) => d.searchClusters?.meta?.nextPageCursor;
const mergeUserClusters = createListMerger<UserClustersData>('userClusters');
const mergeSearchClusters = createListMerger<SearchUserClustersData>('searchClusters');

/** m1731 normalizeId */
function normalizeId(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  return value != null ? String(value).trim() : '';
}

export function useUserClusters({ ownerId, skip = false, searchTerm }: { ownerId?: string | null; skip?: boolean; searchTerm?: string | null } = {}) {
  const viewerId = useViewerId();
  const deletedClusterIds = useClusterStore((s) => s.deletedClusterIds);
  const optimisticCoverUrls = useClusterStore((s) => s.optimisticClusterCoverUrls);
  const pinnedOverrides = useClusterStore((s) => s.pinnedClusterOverrides);
  const pinRecency = useClusterStore((s) => s.pinRecencyByClusterId);
  const clearPinnedClusterOverrides = useClusterStore((s) => s.clearPinnedClusterOverrides);
  const clearOptimisticClusterCoverUrls = useClusterStore((s) => s.clearOptimisticClusterCoverUrls);

  const ownerNorm = normalizeId(ownerId);
  const viewerNorm = normalizeId(viewerId);
  const isOwn = ownerNorm.length > 0 && ownerNorm === viewerNorm;
  // 看别人的主页（或缺 id）只要公开合集
  const filters = useMemo(() => (isOwn ? undefined : { isPrivate: false }), [isOwn]);
  const trimmedTerm = searchTerm?.trim() ?? '';
  const isSearching = Boolean(ownerId && trimmedTerm.length > 0 && !skip);
  const pinStatusUserId = viewerId ?? ownerId ?? '';

  const listVariables = useMemo(
    () => ({
      userId: ownerId ?? '',
      pinStatusUserId,
      includePinnedState: isOwn,
      filters,
      followerId: viewerId ?? undefined,
      meta: { pageSize: USER_CLUSTERS_PAGE_SIZE },
    }),
    [ownerId, pinStatusUserId, isOwn, filters, viewerId],
  );
  const searchVariables = useMemo(
    () => ({
      userId: ownerId ?? '',
      pinStatusUserId,
      includePinnedState: isOwn,
      currentUserId: viewerId ?? undefined,
      searchTerm: trimmedTerm,
      meta: { pageSize: USER_CLUSTERS_PAGE_SIZE },
    }),
    [ownerId, pinStatusUserId, isOwn, viewerId, trimmedTerm],
  );

  const list = useCursorPaginatedQuery<UserClustersData, ClusterListItemDto>(
    UserClustersDocument,
    { variables: listVariables, pause: !ownerId || skip },
    { pageSize: USER_CLUSTERS_PAGE_SIZE, getItems: getUserClusterItems, getNextCursor: getUserClusterNextCursor, mergeData: mergeUserClusters },
  );
  const search = useCursorPaginatedQuery<SearchUserClustersData, ClusterListItemDto>(
    SearchUserClustersDocument,
    { variables: searchVariables, pause: !isSearching, requestPolicy: 'network-only' },
    {
      pageSize: USER_CLUSTERS_PAGE_SIZE,
      getItems: getSearchClusterItems,
      getNextCursor: getSearchClusterNextCursor,
      mergeData: mergeSearchClusters,
      keepPreviousNonEmptyData: true,
    },
  );
  const items = isSearching ? search.items : list.items;

  // 原 t26：服务端置顶状态已与覆盖一致的，清掉覆盖
  useEffect(() => {
    if (items.length === 0) return;
    const ids = items.flatMap((c) => {
      const override = pinnedOverrides[c.id];
      return c.isPinnedToUserProfile !== undefined && override !== undefined && override === c.isPinnedToUserProfile ? [c.id] : [];
    });
    if (ids.length > 0) clearPinnedClusterOverrides(ids);
  }, [clearPinnedClusterOverrides, items, pinnedOverrides]);

  // 原 t28：服务端已经有封面的，清掉乐观封面
  useEffect(() => {
    if (items.length === 0) return;
    const ids = items.flatMap((c) => (c.id != null && coverUrlOf(c) != null ? [c.id] : []));
    if (ids.length > 0) clearOptimisticClusterCoverUrls(ids);
  }, [clearOptimisticClusterCoverUrls, items, optimisticCoverUrls]);

  const userClusters = useMemo(
    () => arrangeUserClusters(items, { optimisticCoverUrls, deletedClusterIds, pinnedOverrides, pinRecency }),
    [deletedClusterIds, items, optimisticCoverUrls, pinRecency, pinnedOverrides],
  );

  // 页面模型（参考版页面直接用 cluster 条目；本版网格吃 ProfileCollection）。置顶状态按覆盖显示
  const collections = useMemo(
    () => userClusters.map((c) => ({ ...mapClusterListItem(c), isPinned: pinnedOverrides[c.id] ?? !!c.isPinnedToUserProfile })),
    [pinnedOverrides, userClusters],
  );

  const active = isSearching ? search : list;
  return {
    userClusters,
    collections,
    loading: active.fetching,
    error: active.error,
    hasNextPage: active.hasNextPage,
    hasResolvedFirstPage: active.hasResolvedFirstPage,
    // 原 t33
    loadMore: () => {
      if (isSearching) {
        if (search.hasNextPage) search.fetchMore();
      } else if (list.hasNextPage) list.fetchMore();
    },
    // 原 t34
    refresh: () => (isSearching ? search.refresh() : list.refresh()),
    isSearching,
    isLoadingInitial: active.isLoadingInitial,
    isFetchingMore: active.isFetchingMore,
    isPullingToRefresh: active.isPullingToRefresh,
    /** 本版过渡用：写操作后重拉（参考版靠缓存更新 / 上传完成通知） */
    revalidate: active.revalidate,
  };
}
