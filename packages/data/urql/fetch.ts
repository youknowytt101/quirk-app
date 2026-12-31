/**
 * 网络请求用的 fetch（m1401：导出 m1402 nitro-fetch 的 fetch，底层 cronet）。
 * 支持 AbortSignal（m1402 abortListener，抛 AbortError），urql 卸载查询时据此取消在途请求。
 *
 * 本版新增（BACKEND_INTEGRATION_PLAN A-2）：fetchWithTimeout 给每个请求加超时（config API_TIMEOUT_MS，缺省 15 秒），
 * 参考版没有超时，弱网时请求会一直挂着。超时抛 RequestTimeoutError（name 'TimeoutError'，api/apiError 据此分成 timeout 类）；
 * 调用方自己的 signal 取消时照旧抛原来的 AbortError。超时只管到响应头回来（读响应体不计）。
 */
// 底层 fetch 按平台分叉：原生 nitro-fetch（platformFetch.ts），浏览器原生 fetch（platformFetch.web.ts）
import { fetch } from './platformFetch';

import { API_TIMEOUT_MS } from '@quirk/core/dataSource';
import { API_CREDENTIALS } from './fetchCredentials';

export { fetch };

export class RequestTimeoutError extends Error {
  constructor(ms: number) {
    super(`Request timed out after ${ms}ms`);
    this.name = 'TimeoutError';
  }
}

export function fetchWithTimeout(input: string, init: RequestInit = {}, timeoutMs: number = API_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const outer = init.signal;
  if (outer) {
    if (outer.aborted) controller.abort();
    else outer.addEventListener('abort', () => controller.abort(), { once: true });
  }
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  // web 版要带 cookie（刷新令牌，见 fetchCredentials.web.ts）；App 为 null
  return (fetch(input, { ...init, ...API_CREDENTIALS, signal: controller.signal }) as Promise<Response>)
    .catch((error: unknown) => {
      throw timedOut ? new RequestTimeoutError(timeoutMs) : error;
    })
    .finally(() => clearTimeout(timer));
}
