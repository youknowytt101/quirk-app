/**
 * 仓库层用：经 urql 客户端发一次 mutation（S4 / F4：mutation 走 fastCacheExchange 才会跑 m1721 的 optimistic / updates）。
 * 参考版页面直接用 useMutation（如 m2111 useDeleteElementsMutation）；本版写操作仍经 Repository，这里给 Repository 一个经 urql 的发法。
 * 有 error 就抛，data 为空也当失败。
 */
import { getUrqlClient } from './client';

export async function mutateOnce<TData>(document: string, variables: Record<string, unknown>): Promise<TData> {
  const result = await getUrqlClient().mutation<TData>(document, variables).toPromise();
  if (result.error) throw result.error;
  if (result.data == null) throw new Error('Empty response');
  return result.data;
}
