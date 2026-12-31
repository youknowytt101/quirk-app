/**
 * 主页公开元素合集 id（m2112 usePublicElementsClusterId 的 fetchPublicElementsClusterId）。
 *
 * 参考版：urqlClient.query(MovePublicElementsClusterId, { userId }, { requestPolicy 缺省 'cache-first' }).toPromise()，
 * 取 normalizeId(data.userPublicElementsCluster.id)，空串返回 null；出错时抛。
 * 调用方：m2194 移除（network-only）、m3094 存到主页、m3305 排序。
 * 查询结果写进缓存后，m1732 updateProfileQueriesForElementConnections 才认得出哪次连接改的是主页。
 */
import type { RequestPolicy } from '@urql/core';

import { MovePublicElementsClusterIdDocument } from '../api/documents';
import { getUrqlClient } from './client';

type PublicElementsClusterData = { userPublicElementsCluster?: { id?: unknown; numberOfElements?: number | null } | null };

/** m1731 normalizeId */
function normalizeId(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  return value != null ? String(value).trim() : '';
}

export async function fetchPublicElementsClusterId(userId: string, requestPolicy: RequestPolicy = 'cache-first'): Promise<string | null> {
  const result = await getUrqlClient().query<PublicElementsClusterData>(MovePublicElementsClusterIdDocument, { userId }, { requestPolicy }).toPromise();
  if (result.error) throw result.error;
  const id = normalizeId(result.data?.userPublicElementsCluster?.id);
  return id.length > 0 ? id : null;
}
