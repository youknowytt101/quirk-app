/**
 * 元素领域的查询钩子（S4 子批 20 起：element 迁 urql）。
 *
 * - useSimilarElements（m2713）：SimilarElements({ elementIds, meta: { pageSize }, viewerId }) 经 m2614 分页，
 *   缺省 pageSize 40（元素页 m2653 传 SIMILAR_PAGE_SIZE 24）；elementIds 没给就用 [elementId]，逐个 String().trim() 去空、Set 去重；
 *   enabled（缺省 true）为假或 id 为空时暂停；mergeData = createListMerger('similarElementsV2')，items 经 mapElementTilesToMasonryElements。
 */
import { useMemo } from 'react';

import { SimilarElementsDocument, SimilarVideosDocument } from '../api/documents';
import { gql } from '../api/graphqlClient';
import { mapElementTile, requireViewerId, toPage, type ElementTileDto, type ListMetadataDto } from '../api/mappers';
import { createListMerger } from './listMergers';
import { useCursorPaginatedQuery } from './useCursorPaginatedQuery';
import { useViewerId } from '../state/session';

/** m2713 _closure0_slot4 */
const SIMILAR_ELEMENTS_DEFAULT_PAGE_SIZE = 40;
const EMPTY: never[] = [];

type SimilarElementsData = { similarElementsV2?: { items?: ElementTileDto[] | null; meta?: ListMetadataDto | null } | null };
/** 原 getItems */
const getSimilarItems = (d: SimilarElementsData) => d.similarElementsV2?.items ?? (EMPTY as ElementTileDto[]);
/** 原 getNextCursor */
const getSimilarNextCursor = (d: SimilarElementsData) => d.similarElementsV2?.meta?.nextPageCursor;
const mergeSimilarElements = createListMerger<SimilarElementsData>('similarElementsV2');

/** 原 _temp：String(id).trim()，空串去掉 */
const normalizeIdList = (id: unknown): string[] => {
  const trimmed = String(id).trim();
  return trimmed.length > 0 ? [trimmed] : [];
};

/** 视频页往上滑的下一批：和 elementId 相似的视频。换种子、拼接由调用方排（features/element/media/videoQueue），所以不做成分页钩子 */
export async function fetchSimilarVideos(elementId: string, cursor: string | null, pageSize: number) {
  const data = await gql<{ similarElementsV2: { items: ElementTileDto[]; meta: ListMetadataDto } }>(SimilarVideosDocument, {
    elementIds: [elementId],
    meta: { pageSize, pageCursor: cursor },
    viewerId: requireViewerId(),
  });
  return toPage(data.similarElementsV2, mapElementTile);
}

export function useSimilarElements({
  elementId,
  elementIds,
  pageSize = SIMILAR_ELEMENTS_DEFAULT_PAGE_SIZE,
  enabled = true,
}: {
  elementId?: string | null;
  elementIds?: string[] | null;
  pageSize?: number;
  enabled?: boolean;
}) {
  const ids = useMemo(() => {
    const source = elementIds ?? (elementId != null ? [elementId] : []);
    return Array.from(new Set(source.flatMap(normalizeIdList)));
  }, [elementId, elementIds]);
  const active = enabled && ids.length > 0;
  const viewerId = useViewerId();
  const variables = useMemo(() => ({ elementIds: active ? ids : [], meta: { pageSize }, viewerId }), [active, ids, pageSize, viewerId]);
  const query = useCursorPaginatedQuery<SimilarElementsData, ElementTileDto>(
    SimilarElementsDocument,
    { variables, pause: !active },
    { pageSize, getItems: getSimilarItems, getNextCursor: getSimilarNextCursor, mergeData: mergeSimilarElements },
  );
  // 原 mapElementTilesToMasonryElements
  const items = useMemo(() => query.items.map(mapElementTile), [query.items]);
  return {
    items,
    loading: query.fetching,
    isLoadingInitial: query.isLoadingInitial,
    isFetchingMore: query.isFetchingMore,
    isPullingToRefresh: query.isPullingToRefresh,
    error: query.error,
    hasNextPage: query.hasNextPage,
    nextPageCursor: query.data?.similarElementsV2?.meta?.nextPageCursor ?? null,
    loadMore: query.fetchMore,
    refresh: query.refresh,
    pageSize,
  };
}
