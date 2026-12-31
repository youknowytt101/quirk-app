/**
 * 主页元素写操作经 urql（S4 子批 17）：保证走 fastCacheExchange（m1729 + m1732 updates）。
 *
 * - 存到主页（m3094 runProfileConnect）：EditElementsConnectionsToClusters 连上公开元素合集。
 *   参考版 input 另带 elementAnalyticsProperties 与 userInteractionSource（resolveSaveAttribution），本版按其余调用填 UNSPECIFIED，待确认。
 * - 从主页移除（m2194 t6）：先 network-only 取公开元素合集 id，再断开它；userInteractionSource Unspecified。
 * - 排序（m3305 onReorder → useReorderClusterElement）：对公开元素合集发 ReorderClusterElement，每次拖动只发被拖的那个（m3258 createReorderCommit）。
 * 公开元素合集 id 取不到时抛错（调用方 toast 失败）。
 */
import { EditElementsConnectionsToClustersDocument, ReorderClusterElementDocument } from '../api/documents';
import { requireUserId } from '../api/mappers';
import { attributionInput, type InteractionContext } from '../models/interactions';
import type { ReorderMove } from '../repositories/ClusterRepository';
import { mutateOnce } from './mutation';
import { fetchPublicElementsClusterId } from './publicElementsCluster';

async function requirePublicElementsClusterId(userId: string, requestPolicy: 'cache-first' | 'network-only') {
  const id = await fetchPublicElementsClusterId(userId, requestPolicy);
  if (id == null) throw new Error('Public elements cluster not found');
  return id;
}

export async function connectElementsToProfile(ids: string[], attribution?: InteractionContext): Promise<void> {
  const userId = requireUserId();
  const clusterId = await requirePublicElementsClusterId(userId, 'cache-first');
  await mutateOnce(EditElementsConnectionsToClustersDocument, {
    input: { userId, elementIds: ids, clusterIdsToConnect: [clusterId], clusterIdsToDisconnect: [], ...attributionInput(attribution) },
  });
}

export async function disconnectElementsFromProfile(ids: string[]): Promise<void> {
  const userId = requireUserId();
  const clusterId = await requirePublicElementsClusterId(userId, 'network-only');
  await mutateOnce(EditElementsConnectionsToClustersDocument, {
    input: { userId, elementIds: ids, clusterIdsToConnect: [], clusterIdsToDisconnect: [clusterId], userInteractionSource: 'UNSPECIFIED' },
  });
}

export async function reorderProfileElement(move: ReorderMove): Promise<void> {
  const clusterId = await requirePublicElementsClusterId(requireUserId(), 'cache-first');
  await mutateOnce(ReorderClusterElementDocument, { input: { clusterId, ...move } });
}
