/**
 * 服务端按固定间隔重算的榜单（搜索页的探索、当前趋势）：FRESH_MS 内拿过就直接用缓存，不再请求（2026-12-23 用户报每次切回搜索页都重新加载）。
 * 每次重取图片地址的签名都会变，网页版的图也跟着重新下载；榜单本身 10 分钟才变一次，重取没有意义。下拉刷新照常走网络。
 */
import { useEffect, useState } from 'react';
import type { RequestPolicy } from 'urql';

import { useViewerId } from '../state/session';

/** 和服务端 discovery/trending.ts 的 CACHE_MS 一致 */
const FRESH_MS = 10 * 60_000;
const fetchedAt = new Map<string, number>();

/** 这次挂载用的请求策略（挂载时定，之后不变） */
export function useFreshPolicy(name: string): RequestPolicy {
  const key = `${name}:${useViewerId() ?? ''}`;
  const [fresh] = useState(() => Date.now() - (fetchedAt.get(key) ?? 0) < FRESH_MS);
  return fresh ? 'cache-first' : 'cache-and-network';
}

/** 登记拿到了新结果。result 是用上面那个策略发的查询的结果；走缓存的那次不算 */
export function useMarkFetched(name: string, policy: RequestPolicy, result: { data?: unknown; fetching: boolean; stale: boolean }) {
  const key = `${name}:${useViewerId() ?? ''}`;
  const arrived = policy !== 'cache-first' && result.data != null && !result.fetching && !result.stale;
  useEffect(() => {
    if (arrived) fetchedAt.set(key, Date.now());
  }, [arrived, key]);
}
