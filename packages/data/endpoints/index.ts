/**
 * 【本版新增】API / 媒体地址池的接线（C-01 第 1 期，docs/C01_ENDPOINT_FAILOVER_DESIGN.md）。逻辑在 endpointPool.ts。
 *
 * - API 池：EXPO_PUBLIC_API_URL（逗号分隔，第一个是主地址）。探测 `<origin>/healthz` 要 200。
 *   apiFetch 把发往主地址的请求改发到当前地址，并按结果给池子记成功 / 网络层失败。
 * - 媒体池：EXPO_PUBLIC_MEDIA_ORIGINS。探测 `<origin>/media/_probe?t=…`：签名不对服务端回 403，
 *   任何 < 500 的响应都说明这条路通（不用在 Caddy 加探测路由；t 防 CF 缓存）。
 *   媒体 URL 由服务端签成主域名，客户端用 mediaUrl() / rewriteMediaDeep() 换成当前域名（签名只盖 key + exp，不含域名）。
 * - 上传地址服务端按来访 origin 拼，换了 API 域名自动跟着换，这里不管。
 * - 池子只有一个地址时：不探测、不改写，行为和以前完全一样。
 */
import { API_URLS, ENDPOINT_BLOCK, MEDIA_ORIGINS } from '@quirk/core/dataSource';
import { getStorage } from '@quirk/core/storage';
import { fetch, fetchWithTimeout } from '../urql/fetch';
import { EndpointPool, originOf, replacePrefix, rewriteDeep, type ProbeFn } from './endpointPool';

export { originOf, replacePrefix } from './endpointPool';

const storage = getStorage('endpoints');

/** 开发包模拟封锁（EXPO_PUBLIC_ENDPOINT_BLOCK，生产包为空） */
const isBlocked = (url: string) => ENDPOINT_BLOCK.length > 0 && ENDPOINT_BLOCK.includes(originOf(url));

const probeApi: ProbeFn = async (url, signal) => {
  if (isBlocked(url)) return false;
  const res = (await fetch(`${originOf(url)}/healthz`, { method: 'GET', signal })) as Response;
  return res.status === 200;
};

const probeMedia: ProbeFn = async (origin, signal) => {
  if (isBlocked(origin)) return false;
  const res = (await fetch(`${origin}/media/_probe?t=${Date.now()}`, { method: 'GET', signal })) as Response;
  return res.status < 500;
};

export const apiPool: EndpointPool | null = API_URLS.length > 0 ? new EndpointPool({ name: 'api', urls: API_URLS, probe: probeApi, storage }) : null;

export const mediaPool: EndpointPool | null =
  MEDIA_ORIGINS.length > 0 ? new EndpointPool({ name: 'media', urls: MEDIA_ORIGINS.map(originOf), probe: probeMedia, storage }) : null;

// API 换了地址，媒体多半也受影响（同一条线路），顺手重探一次
apiPool?.subscribe((url) => {
  if (__DEV__) console.log(`[endpoints] API 换到 ${url}`);
  void mediaPool?.race();
});
mediaPool?.subscribe((origin) => {
  if (__DEV__) console.log(`[endpoints] 媒体换到 ${origin}`);
});

/** 等 API 池正在跑的竞速结束（SSE 建连前用） */
export function apiSettled(): Promise<void> {
  return apiPool?.settled() ?? Promise.resolve();
}

/** 当前 GraphQL 端点（完整 URL，含 /graphql）；没配为 null */
export function currentApiUrl(): string | null {
  return apiPool?.current() ?? null;
}

/** 代理 / CDN 报「源站不可达」的状态码算网络层失败；503 是我们自己的维护态，不算 */
function isGatewayFailure(status: number) {
  return status === 502 || status === 504 || (status >= 520 && status <= 530);
}

/**
 * 发往 API 的 fetch：url 以主地址开头就换成当前地址，结果回报给池子。
 * 调用方自己取消（signal.aborted）不算失败；超时、连不上、网关错误算。
 */
export async function apiFetch(input: string, init: RequestInit = {}, timeoutMs?: number): Promise<Response> {
  const pool = apiPool;
  if (pool == null || !pool.canSwitch) return fetchWithTimeout(input, init, timeoutMs);
  // 冷启动 / 熔断后正在竞速：等结果出来再发（正常情况只多一次 healthz 往返，连接还能复用）
  await pool.settled();
  const used = pool.current();
  const url = replacePrefix(input, pool.primary, used);
  let res: Response;
  try {
    if (isBlocked(url)) throw new TypeError(`[endpoints] 模拟封锁 ${originOf(url)}`);
    res = await fetchWithTimeout(url, init, timeoutMs);
  } catch (e) {
    if (!init.signal?.aborted) pool.reportFailure(used);
    throw e;
  }
  if (isGatewayFailure(res.status)) pool.reportFailure(used);
  else pool.reportSuccess(used);
  return res;
}

function swapMediaOrigin(url: string, to: string): string {
  const pool = mediaPool!;
  for (const origin of pool.urls) {
    const next = replacePrefix(url, origin, to);
    if (next !== url) return next;
  }
  return url;
}

/** 媒体 URL（池子里任何一个域名的）换成当前媒体域名；不是媒体 URL 原样返回 */
export function mediaUrl(url: string): string;
export function mediaUrl(url: string | null | undefined): string | null | undefined;
export function mediaUrl(url: string | null | undefined) {
  const pool = mediaPool;
  if (url == null || pool == null || !pool.canSwitch) return url;
  return swapMediaOrigin(url, pool.current());
}

/** 媒体 URL 换回主域名的写法（当磁盘缓存键用：换域名后缓存照样命中）；不是媒体 URL 原样返回 */
export function canonicalMediaUrl(url: string): string {
  const pool = mediaPool;
  if (pool == null || !pool.canSwitch) return url;
  return swapMediaOrigin(url, pool.primary);
}

/** 整个对象里的媒体 URL 都换成当前媒体域名；没换过域名直接返回原对象（零开销） */
export function rewriteMediaDeep<T>(value: T): T {
  const pool = mediaPool;
  if (pool == null || pool.current() === pool.primary) return value;
  return rewriteDeep(value, pool.primary, pool.current());
}

let mediaErrors: number[] = [];

/** 图片加载失败时调用：30 秒内 5 次就重探媒体池 */
export function reportMediaError() {
  const pool = mediaPool;
  if (pool == null || !pool.canSwitch) return;
  const now = Date.now();
  mediaErrors = mediaErrors.filter((t) => now - t < 30_000);
  mediaErrors.push(now);
  if (mediaErrors.length >= 5) {
    mediaErrors = [];
    void pool.race();
  }
}

/** 冷启动调用一次：池子有备用地址才探测（后台跑，不挡启动） */
export function startEndpointProbes() {
  if (apiPool?.canSwitch) void apiPool.race();
  if (mediaPool?.canSwitch) void mediaPool.race();
}
