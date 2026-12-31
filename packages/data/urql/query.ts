/**
 * 仓库层过渡用：用 urql 客户端发一次查询，取第一份非 stale 结果（S2 / F3 让已迁移领域的 Repository 经 urql 取数）。
 *
 * S4 的 F5 分页钩子（m2614 useCursorPaginatedQuery，第一页 cache-and-network、翻页 network-only）落地后，
 * 页面直接用查询钩子，这个函数随 Repository 的对应方法一起删掉。
 * 现在缺省 network-only：保持改造前「每次挂载都请求、有加载态」的行为不变，结果仍写进 fastCacheExchange。
 * 跳过 stale：fastCacheExchange 对 network-only 会先发一份标 stale 的缓存结果，这里要等网络那份。
 */
import type { RequestPolicy } from '@urql/core';
import { filter, pipe, take, toPromise } from 'wonka';

import { getUrqlClient } from './client';

export async function queryOnce<TData>(document: string, variables: Record<string, unknown>, requestPolicy: RequestPolicy = 'network-only'): Promise<TData> {
  const result = await pipe(
    getUrqlClient().query<TData>(document, variables, { requestPolicy }),
    filter((r) => !r.stale),
    take(1),
    toPromise,
  );
  if (result.error) throw result.error;
  if (result.data == null) throw new Error('Empty response');
  return result.data;
}
