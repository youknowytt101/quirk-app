/**
 * 合集相关的搜索查询（S4：cluster 领域迁 urql，都经 m2614 分页钩子、network-only、keepPreviousNonEmptyData）。
 *
 * - useClusterSearchElements（m3282）：SearchClusterElements({ clusterId, viewerId, searchTerm（trim）, meta: { pageSize 40 } })，
 *   clusterId、用户、搜索词都非空且没 skip 才查；mergeData = createListMerger('searchElements', 'results')
 * - useSelectClusterElementsSearch（m2636 useSelectClusterElements 的查询部分）：SearchGlobalElementsUser({ searchTerm, origin SEARCH_BOX,
 *   userId, contentType IMAGE, enablePublicElements true, meta: { pageSize 40 } })，mergeSearchElements（search.elements.items 拼接）；
 *   选择 / 保存逻辑仍在 SelectClusterElementsScreen
 */
import { useMemo } from 'react';

import { SearchClusterElementsDocument, SearchGlobalElementsUserDocument } from '../api/documents';
import { mapElementTile, mapSearchElement, type ElementTileDto, type ListMetadataDto, type SearchElementDto } from '../api/mappers';
import { CLUSTER_ELEMENT_PAGE_SIZE } from '../models/pageSizes';
import { createListMerger } from './listMergers';
import { useCursorPaginatedQuery } from './useCursorPaginatedQuery';
import { useViewerId } from '../state/session';

type ClusterSearchData = { searchElements?: { results?: { element?: ElementTileDto | null }[] | null; meta?: ListMetadataDto | null } | null };
const clusterSearchGetItems = (d: ClusterSearchData) => (d.searchElements?.results ?? []).flatMap((r) => (r.element ? [r.element] : []));
const clusterSearchGetNextCursor = (d: ClusterSearchData) => d.searchElements?.meta?.nextPageCursor;
const clusterSearchMerge = createListMerger<ClusterSearchData>('searchElements', 'results');

/** m3282 useClusterSearchElements */
export function useClusterSearchElements({
  clusterId,
  searchTerm,
  skip = false,
  pageSize = CLUSTER_ELEMENT_PAGE_SIZE,
}: {
  clusterId: string | null | undefined;
  searchTerm: string | null | undefined;
  skip?: boolean;
  pageSize?: number;
}) {
  const userId = useViewerId();
  const term = (searchTerm ?? '').trim();
  const enabled = Boolean(clusterId && userId && term.length > 0 && !skip);
  const variables = useMemo(
    () => ({ clusterId: clusterId ?? '', viewerId: userId ?? '', searchTerm: term, meta: { pageSize } }),
    [clusterId, userId, term, pageSize],
  );
  const query = useCursorPaginatedQuery<ClusterSearchData, ElementTileDto>(
    SearchClusterElementsDocument,
    { variables, pause: !enabled, requestPolicy: 'network-only' },
    {
      pageSize,
      getItems: clusterSearchGetItems,
      getNextCursor: clusterSearchGetNextCursor,
      mergeData: clusterSearchMerge,
      keepPreviousNonEmptyData: true,
    },
  );
  const elements = useMemo(() => query.items.map(mapElementTile), [query.items]);
  return {
    elements,
    loading: query.fetching,
    isLoadingInitial: query.isLoadingInitial,
    isFetchingMore: query.isFetchingMore,
    isPullingToRefresh: query.isPullingToRefresh,
    error: query.error,
    hasNextPage: query.hasNextPage,
    loadMore: query.fetchMore,
    refresh: query.refresh,
  };
}

type SelectSearchData = { search?: { elements?: { items?: SearchElementDto[] | null; meta?: ListMetadataDto | null } | null } | null };
const selectGetItems = (d: SelectSearchData) => d.search?.elements?.items ?? [];
const selectGetNextCursor = (d: SelectSearchData) => d.search?.elements?.meta?.nextPageCursor;
/** m2636 mergeSearchElements：search.elements.items 拼接 */
function mergeSearchElements(prev: SelectSearchData, next: SelectSearchData): SelectSearchData {
  if (!next.search?.elements) return next;
  return {
    ...next,
    search: {
      ...next.search,
      elements: { ...next.search.elements, items: [...(prev.search?.elements?.items ?? []), ...(next.search.elements.items ?? [])] },
    },
  };
}

/** m2636 useSelectClusterElements 的查询部分 */
export function useSelectClusterElementsSearch({ searchTerm }: { searchTerm: string }) {
  const userId = useViewerId();
  const variables = useMemo(
    () => ({
      searchTerm,
      origin: 'SEARCH_BOX',
      userId: userId ?? undefined,
      contentType: 'IMAGE',
      enablePublicElements: true,
      meta: { pageSize: 40 },
    }),
    [searchTerm, userId],
  );
  const query = useCursorPaginatedQuery<SelectSearchData, SearchElementDto>(
    SearchGlobalElementsUserDocument,
    { variables, pause: searchTerm.length === 0 || userId == null, requestPolicy: 'network-only' },
    { pageSize: 40, getItems: selectGetItems, getNextCursor: selectGetNextCursor, mergeData: mergeSearchElements, keepPreviousNonEmptyData: true },
  );
  const elements = useMemo(() => query.items.map(mapSearchElement), [query.items]);
  return {
    elements,
    loading: query.fetching,
    isLoadingInitial: query.isLoadingInitial,
    hasNextPage: query.hasNextPage,
    loadMore: query.fetchMore,
    error: query.error,
  };
}
