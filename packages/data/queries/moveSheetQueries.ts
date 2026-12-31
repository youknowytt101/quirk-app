/**
 * Move 面板的子合集（m3095 useMoveSheetSubclusters 的取数：每个有子合集的父合集 client.query(MoveSubclusters, { clusterId })，
 * network-only；mapSubclusterItems 转成行数据）。S4：cluster 领域迁 urql。
 * 本版面板的父子树状态仍在 MoveToClusterSheet，这里只提供取数。
 */
import { MoveSubclustersDocument } from '../api/documents';
import { mapSubcluster, type ClusterDetailsDto } from '../api/mappers';
import type { ProfileCollection } from '../models/profile';
import { getUrqlClient } from '../urql/client';

type MoveSubclustersData = { cluster?: { id: string; subClusters?: { items?: ClusterDetailsDto[] | null } | null } | null };

/** m3095 loadParentItems 里的单个父合集取数 */
export async function fetchMoveSubclusters(clusterId: string): Promise<ProfileCollection[]> {
  const result = await getUrqlClient().query<MoveSubclustersData>(MoveSubclustersDocument, { clusterId }, { requestPolicy: 'network-only' }).toPromise();
  if (result.error) throw result.error;
  return (result.data?.cluster?.subClusters?.items ?? []).map(mapSubcluster);
}
