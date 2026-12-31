/**
 * 元素连接面板的查询钩子（S4 子批 21：m2661 + m2662）。
 *
 * - useElementConnectionsClusters：ElementConnectionClusters({ elementId, userId, meta: { pageSize } }) 经 m2614 分页，
 *   getItems = m2662 getElementConnectionClusterItems（elementTopConnections.items.map(i => i.cluster)），
 *   mergeData = createListMerger('elementTopConnections')；totalCount = meta.count ?? 已加载条数
 * - useElementConnectionsProfiles：ElementConnectionProfiles（elementTopUsers.items），同上，createListMerger('elementTopUsers')
 * 两个都缺省 pageSize 30、skip 缺省 false；elementId 为空或 skip 时暂停；userId 取登录用户（可空）。
 */
import { useMemo } from 'react';

import { ElementConnectionClustersDocument, ElementConnectionProfilesDocument } from '../api/documents';
import { mapClusterListItem, mapConnection, type ClusterListItemDto, type ListMetadataDto, type PublicUserDto } from '../api/mappers';
import type { ElementConnectionCluster } from '../models/element';
import { createListMerger } from './listMergers';
import { useCursorPaginatedQuery } from './useCursorPaginatedQuery';
import { useViewerId } from '../state/session';

/** m2661 _closure0_slot4 */
const ELEMENT_CONNECTIONS_PAGE_SIZE = 30;
const EMPTY: never[] = [];

type ConnectionClusterDto = ClusterListItemDto & { isFollowed?: boolean | null; owner?: { id?: string; username?: string | null } | null };
type ConnectionClustersData = {
  elementTopConnections?: {
    items?: ({ cluster?: ConnectionClusterDto | null } | null)[] | null;
    meta?: (ListMetadataDto & { count?: number | null }) | null;
  } | null;
};
type ConnectionProfilesData = {
  elementTopUsers?: { items?: PublicUserDto[] | null; meta?: (ListMetadataDto & { count?: number | null }) | null } | null;
};

/** m2662 getElementConnectionClusterItems（null 的 cluster 也照样留在数组里，映射时跳过） */
const getConnectionClusterItems = (d: ConnectionClustersData) =>
  d.elementTopConnections?.items?.map((i) => i?.cluster ?? null) ?? (EMPTY as (ConnectionClusterDto | null)[]);
/** 原 _temp2 */
const getConnectionClustersNextCursor = (d: ConnectionClustersData) => d.elementTopConnections?.meta?.nextPageCursor;
/** 原 _temp4 */
const getConnectionProfileItems = (d: ConnectionProfilesData) => d.elementTopUsers?.items ?? (EMPTY as PublicUserDto[]);
/** 原 _temp5 */
const getConnectionProfilesNextCursor = (d: ConnectionProfilesData) => d.elementTopUsers?.meta?.nextPageCursor;
const mergeConnectionClusters = createListMerger<ConnectionClustersData>('elementTopConnections');
const mergeConnectionProfiles = createListMerger<ConnectionProfilesData>('elementTopUsers');

type Args = { elementId?: string | null; skip?: boolean; pageSize?: number };

function useConnectionVariables(elementId: string | null | undefined, pageSize: number) {
  const userId = useViewerId();
  return useMemo(() => ({ elementId: elementId ?? '', userId: userId ?? undefined, meta: { pageSize } }), [elementId, userId, pageSize]);
}

export function useElementConnectionsClusters({ elementId, skip = false, pageSize = ELEMENT_CONNECTIONS_PAGE_SIZE }: Args = {}) {
  const variables = useConnectionVariables(elementId, pageSize);
  const query = useCursorPaginatedQuery<ConnectionClustersData, ConnectionClusterDto | null>(
    ElementConnectionClustersDocument,
    { variables, pause: !elementId || skip },
    { pageSize, getItems: getConnectionClusterItems, getNextCursor: getConnectionClustersNextCursor, mergeData: mergeConnectionClusters },
  );
  const items = useMemo<ElementConnectionCluster[]>(
    () => query.items.flatMap((c) => (c ? [{ ...mapClusterListItem(c), ownerUsername: c.owner?.username ?? '', isFollowed: !!c.isFollowed }] : [])),
    [query.items],
  );
  return {
    items,
    totalCount: query.data?.elementTopConnections?.meta?.count ?? query.items.length,
    loading: query.fetching,
    isLoadingInitial: query.isLoadingInitial,
    isFetchingMore: query.isFetchingMore,
    isPullingToRefresh: query.isPullingToRefresh,
    hasNextPage: query.hasNextPage,
    error: query.error,
    loadMore: query.fetchMore,
    refresh: query.refresh,
  };
}

export function useElementConnectionsProfiles({ elementId, skip = false, pageSize = ELEMENT_CONNECTIONS_PAGE_SIZE }: Args = {}) {
  const variables = useConnectionVariables(elementId, pageSize);
  const query = useCursorPaginatedQuery<ConnectionProfilesData, PublicUserDto>(
    ElementConnectionProfilesDocument,
    { variables, pause: !elementId || skip },
    { pageSize, getItems: getConnectionProfileItems, getNextCursor: getConnectionProfilesNextCursor, mergeData: mergeConnectionProfiles },
  );
  const items = useMemo(() => query.items.map(mapConnection), [query.items]);
  return {
    items,
    totalCount: query.data?.elementTopUsers?.meta?.count ?? query.items.length,
    loading: query.fetching,
    isLoadingInitial: query.isLoadingInitial,
    isFetchingMore: query.isFetchingMore,
    isPullingToRefresh: query.isPullingToRefresh,
    hasNextPage: query.hasNextPage,
    error: query.error,
    loadMore: query.fetchMore,
    refresh: query.refresh,
  };
}
