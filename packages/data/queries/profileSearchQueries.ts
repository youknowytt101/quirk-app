/**
 * 主页搜索与全部元素的查询钩子（S4 子批 12：profile 领域迁 urql 第二批）。
 *
 * - m2651：主页搜索筛选 → GraphQL 枚举（getProfileSearchContentType / getProfileSearchOrder）
 * - useProfileSearchElements（m2648）：m3323 主页搜索与 m2640 全部元素搜索共用
 * - useProfileSearchClusters（m3324）：主页搜索里的合集，每页 3 个
 * - useAllElements（m2639 的查询部分）：收藏页（路由名 AllElements）
 * - useSavedCount（本版 2026-12-22）：只要收藏总数，首页侧边栏「收藏」行尾用
 */
import { useMemo } from 'react';
import { useQuery } from 'urql';

import { GetAllElementsUserDocument, ProfileSearchClustersDocument, SearchProfileElementTilesDocument } from '../api/documents';
import { mapClusterListItem, mapElementTile, type ClusterListItemDto, type ElementTileDto, type ListMetadataDto } from '../api/mappers';
import { CLUSTER_ELEMENT_PAGE_SIZE } from '../models/pageSizes';
import { DEFAULT_PROFILE_SEARCH_FILTERS, type ProfileElementTypeFilter, type ProfileSortBy } from '../models/profile';
import { createListMerger } from './listMergers';
import { useCursorPaginatedQuery } from './useCursorPaginatedQuery';
import { useClusterStore } from '../state/clusterStore';
import { useSessionStore, useViewerId } from '../state/session';

/** 原模块常量空数组 */
const EMPTY: never[] = [];

// ---- m2651 ----

/** m2651 getProfileSearchContentType（ElementContentTypeFilter，m1362）：'all' → undefined（不传） */
export function getProfileSearchContentType(elementType: ProfileElementTypeFilter): string | undefined {
  switch (elementType) {
    case 'images':
      return 'IMAGE';
    case 'videos':
      return 'VIDEO';
    case 'urls':
      return 'LINK';
    case 'notes':
      return 'NOTE';
    default:
      return undefined;
  }
}

/** m2651 getProfileSearchOrder（ElementOrder，m1362）：缺省 RELEVANT */
export function getProfileSearchOrder(sortBy: ProfileSortBy): string {
  switch (sortBy) {
    case 'newest':
      return 'LATEST';
    case 'oldest':
      return 'OLDEST';
    case 'mostPopular':
      return 'POPULAR';
    default:
      return 'RELEVANT';
  }
}

// ---- m2648 useProfileSearchElements ----

type SearchResultItem = { element?: ElementTileDto | null };
type SearchProfileElementsData = { searchElements?: { results?: SearchResultItem[] | null; meta?: ListMetadataDto | null } | null };
const getSearchElementResults = (d: SearchProfileElementsData) => d.searchElements?.results ?? (EMPTY as SearchResultItem[]);
const getSearchElementsNextCursor = (d: SearchProfileElementsData) => d.searchElements?.meta?.nextPageCursor;
const mergeSearchElements = createListMerger<SearchProfileElementsData>('searchElements', 'results');

/**
 * m2648：SearchProfileElementTiles 分页 40（CLUSTER_ELEMENT_PAGE_SIZE）、network-only、preserveDataOnPause；
 * 有 userId、搜索词非空且没 skip 才发
 */
export function useProfileSearchElements({
  userId,
  searchTerm,
  elementType = DEFAULT_PROFILE_SEARCH_FILTERS.elementType,
  sortBy = DEFAULT_PROFILE_SEARCH_FILTERS.sortBy,
  skip = false,
}: {
  userId?: string | null;
  searchTerm?: string | null;
  elementType?: ProfileElementTypeFilter;
  sortBy?: ProfileSortBy;
  skip?: boolean;
}) {
  const viewerId = useViewerId();
  const trimmedTerm = searchTerm?.trim() ?? '';
  const enabled = Boolean(userId && trimmedTerm.length > 0 && !skip);
  const contentType = getProfileSearchContentType(elementType);
  const order = getProfileSearchOrder(sortBy);
  const variables = useMemo(
    () => ({
      viewerId: viewerId ?? '',
      searchTerm: trimmedTerm,
      contentType,
      order,
      userId: userId ?? '',
      meta: { pageSize: CLUSTER_ELEMENT_PAGE_SIZE },
    }),
    [viewerId, trimmedTerm, contentType, order, userId],
  );
  const query = useCursorPaginatedQuery<SearchProfileElementsData, SearchResultItem>(
    SearchProfileElementTilesDocument,
    { variables, pause: !enabled, requestPolicy: 'network-only' },
    {
      pageSize: CLUSTER_ELEMENT_PAGE_SIZE,
      getItems: getSearchElementResults,
      getNextCursor: getSearchElementsNextCursor,
      mergeData: mergeSearchElements,
      preserveDataOnPause: true,
    },
  );
  // 原 mapElementTileResultsToMasonryElements
  const elements = useMemo(() => query.items.flatMap((r) => (r.element ? [mapElementTile(r.element)] : [])), [query.items]);
  return {
    elements,
    loading: query.fetching,
    isLoadingInitial: query.isLoadingInitial,
    isFetchingMore: query.isFetchingMore,
    isPullingToRefresh: query.isPullingToRefresh,
    error: query.error,
    hasNextPage: query.hasNextPage,
    hasResolvedFirstPage: query.hasResolvedFirstPage,
    loadMore: query.fetchMore,
    refresh: query.refresh,
  };
}

// ---- m3324 useProfileSearchClusters ----

type ProfileSearchClustersData = { clusters?: { items?: ClusterListItemDto[] | null; meta?: ListMetadataDto | null } | null };
/** 原 _closure0_slot4：每页 3 个 */
const PROFILE_SEARCH_CLUSTERS_PAGE_SIZE = 3;
const getProfileSearchClusterItems = (d: ProfileSearchClustersData) => d.clusters?.items ?? (EMPTY as ClusterListItemDto[]);
const getProfileSearchClusterNextCursor = (d: ProfileSearchClustersData) => d.clusters?.meta?.nextPageCursor ?? null;
const mergeProfileSearchClusters = createListMerger<ProfileSearchClustersData>('clusters');

/**
 * m3324：内联 ProfileSearchClusters（clusters(filters: { ownerId, isPrivate, searchTerm })）每页 3 个、network-only、
 * preserveDataOnPause；看别人主页 isPrivate false；结果去掉 deletedClusterIds
 */
export function useProfileSearchClusters({ userId, searchTerm, skip = false }: { userId?: string | null; searchTerm?: string | null; skip?: boolean }) {
  const viewerId = useViewerId();
  const deletedClusterIds = useClusterStore((s) => s.deletedClusterIds);
  const trimmedTerm = searchTerm?.trim() ?? '';
  const enabled = Boolean(userId && trimmedTerm.length > 0 && !skip);
  const isOwn = userId != null && viewerId != null && userId === viewerId;
  const variables = useMemo(
    () => ({
      ownerId: userId ?? '',
      pinStatusUserId: viewerId ?? userId ?? '',
      includePinnedState: false,
      currentUserId: viewerId ?? undefined,
      searchTerm: trimmedTerm,
      isPrivate: isOwn ? undefined : false,
      meta: { pageSize: PROFILE_SEARCH_CLUSTERS_PAGE_SIZE },
    }),
    [userId, viewerId, trimmedTerm, isOwn],
  );
  const query = useCursorPaginatedQuery<ProfileSearchClustersData, ClusterListItemDto>(
    ProfileSearchClustersDocument,
    { variables, pause: !enabled, requestPolicy: 'network-only' },
    {
      pageSize: PROFILE_SEARCH_CLUSTERS_PAGE_SIZE,
      getItems: getProfileSearchClusterItems,
      getNextCursor: getProfileSearchClusterNextCursor,
      mergeData: mergeProfileSearchClusters,
      preserveDataOnPause: true,
    },
  );
  const clusters = useMemo(() => {
    if (deletedClusterIds.length === 0) return query.items;
    const deleted = new Set(deletedClusterIds);
    return query.items.filter((c) => !deleted.has(c.id));
  }, [deletedClusterIds, query.items]);
  const collections = useMemo(() => clusters.map(mapClusterListItem), [clusters]);
  return {
    clusters,
    collections,
    loading: query.fetching,
    error: query.error,
    isLoadingInitial: query.isLoadingInitial,
    hasResolvedFirstPage: query.hasResolvedFirstPage,
    refresh: query.refresh,
  };
}

// ---- m2639 全部元素（查询部分） ----

type AllElementsData = { allElements?: { items?: ElementTileDto[] | null; meta?: ListMetadataDto | null } | null };
/** 原 getAllElementsItems / getAllElementsNextCursor */
const getAllElementsItems = (d: AllElementsData) => d.allElements?.items ?? (EMPTY as ElementTileDto[]);
const getAllElementsNextCursor = (d: AllElementsData) => d.allElements?.meta?.nextPageCursor;
const mergeAllElements = createListMerger<AllElementsData>('allElements');

/** m2639：GetAllElementsUser({ userId, viewerId, meta: { pageSize 40 }, order: LATEST })，没登录暂停，refetchOnFocus */
export function useAllElements() {
  const viewerId = useSessionStore((s) => s.user?.id);
  const variables = useMemo(
    () => ({ userId: viewerId ?? '', viewerId: viewerId ?? '', meta: { pageSize: CLUSTER_ELEMENT_PAGE_SIZE }, order: 'LATEST' }),
    [viewerId],
  );
  const query = useCursorPaginatedQuery<AllElementsData, ElementTileDto>(
    GetAllElementsUserDocument,
    { variables, pause: !viewerId, refetchOnFocus: true },
    { pageSize: CLUSTER_ELEMENT_PAGE_SIZE, getItems: getAllElementsItems, getNextCursor: getAllElementsNextCursor, mergeData: mergeAllElements },
  );
  const elements = useMemo(() => query.items.map(mapElementTile), [query.items]);
  /** 全部元素总数：m2639 / m3009 都取这个查询的 allElements.meta.count（不是主页资料里的 statistics.numberOfElements，那个只算主页作品） */
  const totalCount = (query.data as AllElementsData | undefined)?.allElements?.meta?.count ?? null;
  return { ...query, elements, totalCount };
}

/** 收藏总数：和 useAllElements 同一个查询，只取 1 个元素。active 为 false 时不发（侧边栏一直挂着，打开时才查） */
export function useSavedCount(active: boolean): number | null {
  const viewerId = useSessionStore((s) => s.user?.id);
  const variables = useMemo(() => ({ userId: viewerId ?? '', viewerId: viewerId ?? '', meta: { pageSize: 1 }, order: 'LATEST' }), [viewerId]);
  const [{ data }] = useQuery<AllElementsData>({
    query: GetAllElementsUserDocument,
    variables,
    pause: !viewerId || !active,
    requestPolicy: 'cache-and-network',
  });
  return data?.allElements?.meta?.count ?? null;
}
