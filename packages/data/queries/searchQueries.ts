/**
 * 搜索结果的查询钩子（S4：search 领域结果标签迁到 urql，都经 m2614 useCursorPaginatedQuery、requestPolicy network-only）。
 *
 * - useExploreSearchElements（m3235）：SearchGlobalElementTiles，缺省 pageSize 120；
 *   变量 searchTerm（trim）、origin SEARCH_BOX、viewerId、order（sortBy → ElementOrder）、contentType（elementType → ElementContentTypeFilter）、
 *   searchColor（normalizeHexColor 后去 '#' 转大写）、searchUserId / followerId（m3236 getSourceFilters）；
 *   pause = 搜索词为空且没有颜色；mergeData = createListMerger('searchElements', 'results')；keepPreviousNonEmptyData
 * - 参考版还有 useExploreSearchProducts（m3506 / m3507，Products 标签的商品搜索）；本版 2026-11-18 随原商城去掉商品，删除
 * - 参考版还有 useExploreSearchClusters（m3229，合集标签）；2026-12-23 用户要求结果标签照同类产品，没有合集了，删除（联想里照旧有合集）
 * - useExploreSearchProfiles（m3244）：SearchUsers，缺省 20，变量 searchTerm（不 trim）+ userId，mergeSearchUsers
 *
 * 和参考版的差异：结果映射成本版页面模型（mapElementTile / mapSearchClusterResult / mapSearchUserResult）。
 */
import { useMemo } from 'react';
import { useQuery } from 'urql';

import { GlobalSearchTypeaheadClustersDocument, SearchAutocompleteDocument, SearchGlobalElementTilesDocument, SearchUsersDocument } from '../api/documents';
import {
  mapElementTile,
  mapSearchClusterResult,
  mapSearchUserResult,
  type ClusterResultDto,
  type ElementTileDto,
  type ListMetadataDto,
  type PublicUserDto,
} from '../api/mappers';
import { createListMerger } from './listMergers';
import { useCursorPaginatedQuery } from './useCursorPaginatedQuery';
import { useViewerId } from '../state/session';
import { useDebounce } from '@quirk/core/useDebounce';
import { normalizeHexColor } from '@quirk/core/colorConversion';

/** m3235 模块常量 */
const SEARCH_ELEMENTS_PAGE_SIZE = 120;
/** m3244 模块常量 */
const SEARCH_PROFILES_PAGE_SIZE = 20;

export type ExploreSourceOption = 'allQuirk' | 'myQuirk' | 'following' | string;
export type ExploreElementType = 'images' | 'videos' | 'urls' | 'notes' | string | null | undefined;
export type ExploreSortBy = 'relevant' | 'latest' | 'oldest' | 'popular' | 'random' | string | null | undefined;

/** m3235 getContentType（m1362 ElementContentTypeFilter） */
function getContentType(elementType: ExploreElementType) {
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

/** m3235 getOrder（m1362 ElementOrder），其余都是 RELEVANT */
function getOrder(sortBy: ExploreSortBy) {
  switch (sortBy) {
    case 'latest':
      return 'LATEST';
    case 'oldest':
      return 'OLDEST';
    case 'popular':
      return 'POPULAR';
    case 'random':
      return 'RANDOM';
    default:
      return 'RELEVANT';
  }
}

/** m3236 getSourceFilters */
function getSourceFilters(sourceOption: ExploreSourceOption | null | undefined, userId: string | null | undefined) {
  if (sourceOption === 'myQuirk') return { searchUserId: userId ?? undefined, followerId: undefined };
  if (sourceOption === 'following') return { searchUserId: undefined, followerId: userId ?? undefined };
  return { searchUserId: undefined, followerId: undefined };
}

// ---- 元素 ----

type ElementResult = { slateId?: string | null; block?: unknown; element: ElementTileDto | null };
type SearchElementsData = { searchElements?: { results?: ElementResult[] | null; meta?: ListMetadataDto | null } | null };

/** 原 _temp2 / _temp3 */
const elementsGetItems = (d: SearchElementsData) => d.searchElements?.results ?? [];
const elementsGetNextCursor = (d: SearchElementsData) => d.searchElements?.meta?.nextPageCursor ?? null;
const elementsMerge = createListMerger<SearchElementsData>('searchElements', 'results');

type SearchElementsOptions = {
  searchTerm: string;
  searchColor?: string | null;
  sourceOption?: ExploreSourceOption | null;
  elementType?: ExploreElementType;
  sortBy?: ExploreSortBy;
  pageSize?: number;
};

function useSearchElementResults({ searchTerm, searchColor, sourceOption, elementType, sortBy, pageSize = SEARCH_ELEMENTS_PAGE_SIZE }: SearchElementsOptions) {
  const userId = useViewerId();
  const term = searchTerm.trim();
  const normalizedColor = normalizeHexColor(searchColor?.trim() ?? '');
  const color = normalizedColor != null ? normalizedColor.slice(1).toUpperCase() : undefined;
  const enabled = term.length > 0 || color != null;
  const contentType = getContentType(elementType);
  const order = getOrder(sortBy);
  const { searchUserId, followerId } = getSourceFilters(sourceOption, userId);
  const variables = useMemo(
    () => ({
      searchTerm: term,
      origin: 'SEARCH_BOX',
      viewerId: userId ?? '',
      meta: { pageSize },
      order,
      contentType,
      searchColor: color,
      searchUserId,
      followerId,
    }),
    [term, userId, pageSize, order, contentType, color, searchUserId, followerId],
  );
  return useCursorPaginatedQuery<SearchElementsData, ElementResult>(
    SearchGlobalElementTilesDocument,
    { variables, pause: !enabled, requestPolicy: 'network-only' },
    { pageSize, getItems: elementsGetItems, getNextCursor: elementsGetNextCursor, mergeData: elementsMerge, keepPreviousNonEmptyData: true },
  );
}

/** 原 _temp4 / _temp5：只留有元素的结果 */
const tilesOf = (results: readonly ElementResult[]) => results.flatMap((r) => (r.element ? [r.element] : []));

/** m3235 useExploreSearchElements */
export function useExploreSearchElements(options: SearchElementsOptions) {
  const query = useSearchElementResults(options);
  const elements = useMemo(() => tilesOf(query.items).map(mapElementTile), [query.items]);
  return {
    elements,
    results: query.items,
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

// ---- 用户 ----

type SearchUsersData = { search?: { users?: { items?: PublicUserDto[] | null; meta?: ListMetadataDto | null } | null } | null };
const usersGetItems = (d: SearchUsersData) => d.search?.users?.items ?? [];
const usersGetNextCursor = (d: SearchUsersData) => d.search?.users?.meta?.nextPageCursor;

/** 原 mergeSearchUsers：新一页没有 search.users 就用新一页，否则 items 拼接 */
function mergeSearchUsers(prev: SearchUsersData, next: SearchUsersData): SearchUsersData {
  const prevItems = prev.search?.users?.items ?? [];
  const nextItems = next.search?.users?.items ?? [];
  if (!next.search?.users) return next;
  return { ...next, search: { ...next.search, users: { ...next.search.users, items: [...prevItems, ...nextItems] } } };
}

/** m3244 useExploreSearchProfiles */
export function useExploreSearchProfiles({ searchTerm, pageSize = SEARCH_PROFILES_PAGE_SIZE }: { searchTerm: string; pageSize?: number }) {
  const userId = useViewerId();
  const enabled = searchTerm.trim().length > 0;
  const variables = useMemo(() => ({ searchTerm, meta: { pageSize }, userId: userId ?? null }), [searchTerm, pageSize, userId]);
  const query = useCursorPaginatedQuery<SearchUsersData, PublicUserDto>(
    SearchUsersDocument,
    { variables, pause: !enabled, requestPolicy: 'network-only' },
    { pageSize, getItems: usersGetItems, getNextCursor: usersGetNextCursor, mergeData: mergeSearchUsers, keepPreviousNonEmptyData: true },
  );
  const users = useMemo(() => query.items.map(mapSearchUserResult), [query.items]);
  return {
    users,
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

// ---- 联想 ----
// m3511 useSearchStarters（落地页起点卡片）随 2026-11-29 搜索页改版（落地页换成最近搜索 + 最近观看）删掉

/** m3512 模块常量 */
const TYPEAHEAD_PAGE_SIZE = 6;
const TYPEAHEAD_DEBOUNCE_MS = 300;

type AutocompleteData = {
  search?: { autocompleteSuggestions?: { items?: { searchTerm: string }[] | null } | null; users?: { items?: PublicUserDto[] | null } | null } | null;
};
type TypeaheadClustersData = { searchClusters?: { items?: ClusterResultDto[] | null } | null };

/**
 * m3512 useSearchTypeahead：搜索词 trim 后防抖（缺省 300ms），非空才查；
 * SearchAutocomplete（词 + 用户）和 GlobalSearchTypeaheadClusters（合集）两个查询并行，都是 network-only，pageSize 缺省 6
 */
export function useSearchTypeahead({
  searchTerm,
  enabled = true,
  pageSize = TYPEAHEAD_PAGE_SIZE,
  debounceMs = TYPEAHEAD_DEBOUNCE_MS,
}: {
  searchTerm: string | null | undefined;
  enabled?: boolean;
  pageSize?: number;
  debounceMs?: number;
}) {
  const userId = useViewerId();
  const trimmed = (searchTerm ?? '').trim();
  const { debouncedValue } = useDebounce(trimmed, debounceMs);
  const active = enabled && debouncedValue.length > 0;
  const variables = useMemo(() => ({ searchTerm: debouncedValue, meta: { pageSize }, userId: userId ?? null }), [debouncedValue, pageSize, userId]);
  const [auto] = useQuery<AutocompleteData>({ query: SearchAutocompleteDocument, variables, pause: !active, requestPolicy: 'network-only' });
  const [clustersResult] = useQuery<TypeaheadClustersData>({
    query: GlobalSearchTypeaheadClustersDocument,
    variables,
    pause: !active,
    requestPolicy: 'network-only',
  });
  const suggestionItems = auto.data?.search?.autocompleteSuggestions?.items;
  const userItems = auto.data?.search?.users?.items;
  const clusterItems = clustersResult.data?.searchClusters?.items;
  const suggestions = useMemo(() => (suggestionItems ?? []).map((s) => s.searchTerm), [suggestionItems]);
  const users = useMemo(() => (userItems ?? []).map(mapSearchUserResult), [userItems]);
  const clusters = useMemo(() => (clusterItems ?? []).map(mapSearchClusterResult), [clusterItems]);
  return {
    searchTerm: debouncedValue,
    suggestions,
    users,
    clusters,
    loading: auto.fetching || clustersResult.fetching,
    error: auto.error ?? clustersResult.error,
    stale: auto.stale || clustersResult.stale,
    isDebouncing: trimmed !== debouncedValue,
  };
}
