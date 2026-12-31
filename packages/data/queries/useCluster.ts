/**
 * 合集页数据（m3256 useCluster，S4：cluster 领域迁 urql）。
 *
 * - 详情：ClusterDetails({ id, userId })，cache-first；skip、clusterId 为空或没登录时暂停
 * - 元素：GetClusterElementsUser({ clusterId, meta: { pageSize 40 }, viewerId }) 经 m2614 分页钩子，
 *   getItems = elements.items 里有 element 的（原 getClusterElementItems），mergeData = createListMerger('elements')，refetchOnFocus 透传
 * - refetchOnFocus：第一次 focus 只记标记，之后每次 focus 详情 network-only 重拉（原 t22）
 * - 置顶：ClusterDetails 不带，取 clusterStore 的 pinnedClusterOverrides，再退回 selectedCluster（列表带进来的）isPinnedToUserProfile
 *
 * 没做（参考版有）：上传完成 / 新建元素完成后自动重拉（原 t23：useLatestCompletedUpload / useLatestCompletedPendingElementCreate，
 * 本版没有这两个上传状态 store）；详情回来后写回 selectedCluster（本版 selectedCluster 只存置顶，见 clusterStore）。
 */
import { useScreenFocusEffect } from '@quirk/core/screenFocus';
import { useCallback, useMemo, useRef } from 'react';
import { useQuery } from 'urql';

import { ClusterDetailsDocument, GetClusterElementsUserDocument } from '../api/documents';
import { mapClusterDetails, mapElementTile, mapSubcluster, type ClusterDetailsDto, type ElementTileDto, type ListMetadataDto } from '../api/mappers';
import { createListMerger } from './listMergers';
import { useCursorPaginatedQuery } from './useCursorPaginatedQuery';
import { useClusterStore } from '../state/clusterStore';
import { useViewerId } from '../state/session';

/** m3256 / F5：合集元素页大小 */
const CLUSTER_ELEMENTS_PAGE_SIZE = 40;

type ClusterDetailsData = { cluster?: ClusterDetailsDto | null };
type ClusterElementsData = { elements?: { items?: { element?: ElementTileDto | null }[] | null; meta?: ListMetadataDto | null } | null };

/** 原 getClusterElementItems */
const getItems = (d: ClusterElementsData) => (d.elements?.items ?? []).flatMap((i) => (i.element ? [i.element] : []));
/** 原 getClusterElementNextCursor */
const getNextCursor = (d: ClusterElementsData) => d.elements?.meta?.nextPageCursor;
const mergeData = createListMerger<ClusterElementsData>('elements');

export function useCluster({
  clusterId,
  userId: userIdArg,
  skip = false,
  refetchOnFocus = false,
}: {
  clusterId: string;
  userId?: string | null;
  skip?: boolean;
  refetchOnFocus?: boolean;
}) {
  const me = useViewerId();
  const selectedCluster = useClusterStore((s) => s.selectedCluster);
  const pinOverride = useClusterStore((s) => s.pinnedClusterOverrides[clusterId]);
  const pauseDetails = skip || clusterId.length === 0 || me == null;
  const detailsVariables = useMemo(() => ({ id: clusterId, userId: userIdArg ?? me ?? undefined }), [clusterId, userIdArg, me]);
  const [detailsResult, reexecuteQuery] = useQuery<ClusterDetailsData>({
    query: ClusterDetailsDocument,
    variables: detailsVariables,
    pause: pauseDetails,
    requestPolicy: 'cache-first',
  });
  const detailsCluster = detailsResult.data?.cluster ?? null;

  const isPinned = pinOverride ?? (selectedCluster?.id === clusterId ? selectedCluster.isPinnedToUserProfile === true : false);
  const cluster = useMemo(() => (detailsCluster ? mapClusterDetails(detailsCluster, me, isPinned) : null), [detailsCluster, me, isPinned]);
  const subClusters = useMemo(() => (detailsCluster?.subClusters?.items ?? []).map(mapSubcluster), [detailsCluster]);

  const elementsVariables = useMemo(() => ({ clusterId, meta: { pageSize: CLUSTER_ELEMENTS_PAGE_SIZE }, viewerId: me ?? '' }), [clusterId, me]);
  const elementsQuery = useCursorPaginatedQuery<ClusterElementsData, ElementTileDto>(
    GetClusterElementsUserDocument,
    { variables: elementsVariables, pause: pauseDetails, refetchOnFocus },
    { pageSize: CLUSTER_ELEMENTS_PAGE_SIZE, getItems, getNextCursor, mergeData },
  );
  const elements = useMemo(() => elementsQuery.items.map(mapElementTile), [elementsQuery.items]);

  // 原 t22：refetchOnFocus 时第一次 focus 只记标记，之后详情 network-only 重拉
  const focusSeenRef = useRef(false);
  useScreenFocusEffect(
    useCallback(() => {
      if (!refetchOnFocus || pauseDetails) return;
      if (!focusSeenRef.current) {
        focusSeenRef.current = true;
        return;
      }
      reexecuteQuery({ requestPolicy: 'network-only' });
    }, [refetchOnFocus, pauseDetails, reexecuteQuery]),
  );

  // 本版：合集不存在 / 看不了（已删、私密、拉黑，服务端 cluster 返回 null 或元素查询报 NOT_FOUND）
  const notFound =
    (!detailsResult.fetching && detailsResult.error == null && detailsResult.data != null && detailsResult.data.cluster == null) ||
    (elementsQuery.error?.graphQLErrors.some((e) => e.extensions?.code === 'NOT_FOUND') ?? false);

  return {
    cluster,
    notFound,
    subClusters,
    elements,
    isLoadingInitial: elementsQuery.isLoadingInitial,
    isFetchingMore: elementsQuery.isFetchingMore,
    isPullingToRefresh: elementsQuery.isPullingToRefresh,
    hasNextPage: elementsQuery.hasNextPage,
    loadMore: elementsQuery.fetchMore,
    refreshElements: elementsQuery.refresh,
    revalidateElements: elementsQuery.revalidate,
    fetching: detailsResult.fetching,
    stale: detailsResult.stale,
    error: detailsResult.error,
    elementsError: elementsQuery.error,
    reexecuteQuery,
  };
}
