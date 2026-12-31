/**
 * urql 客户端（m1705）。
 *
 * - exchanges 顺序照参考版：[fastCacheExchange(fastCacheConfig), authExchange, fetchExchange]
 * - fetch：react-native-nitro-fetch（m1401）；preferGetMethod false；fetchOptions 固定 POST + Content-Type / clientHeaders()
 * - 没有全局 requestPolicy（urql 缺省 cache-first），各查询自己指定（分页钩子缺省 cache-and-network，见 S4）
 * - authState 跟着令牌变化同步（原 subscribeToTokenChanges → syncAuthTokenFn）
 * - clearUrqlCache：清旧 graphcache MMKV 残留（m1708）→ 重建 Client（内存缓存随之丢弃）→ 通知订阅方（原 emitUrqlClientChange）
 *
 * 和参考版的差异：
 * - fastCacheConfig 见 fastCacheConfig.ts（m1721）：updates / optimistic 目前只接了 element.deleteElements，其余随对应 mutation 迁到 urql 时补
 * - 仓库层 gql() 也经这个 Client（S7-1，见 api/graphqlClient.ts），只有令牌刷新直发（同m1400）
 * - Client 在首次取快照时建（App 挂 Provider 时），参考版是模块加载即建
 * - 2026-12-05 删掉 mock 数据层（用户定）：mockExchange 末端和按域分流（A-7）一起删了，链末尾只有网络末端
 *
 * 本版新增（BACKEND_INTEGRATION_PLAN A-2 / A-3）：
 * - fetch 换成带超时的 fetchWithTimeout（urql/fetch），外面再包一层 C-01 地址池（data/endpoints apiFetch）
 * - 最外层 mediaOriginExchange（C-01）：结果里的媒体 URL 换成当前媒体域名。缓存里存的仍是服务端给的主域名，
 *   出缓存时才改写，所以换回主域名不用清缓存；没换过域名时原样透传
 * - 网络末端最前面加 persistedExchange：生产包只发 persisted document 的哈希（KI-77①，urql/persistedExchange）
 * - 游客（2026-12-13，api/guestSession.ts）：没有登录会话时请求带 x-guest-token，第一个请求前先领身份；
 *   游客发要登录的 mutation 在网络末端最前面拦下（guestWriteGuard），弹登录页、不发给服务端
 */
import { Client, composeExchanges, fetchExchange, makeResult, type Exchange } from '@urql/core';
import { authExchange } from '@urql/exchange-auth';
import { filter, map, merge, pipe, share } from 'wonka';

import { API_URL } from '@quirk/core/dataSource';
import { getStorage } from '@quirk/core/storage';
import { guestSession } from '../api/guestSession';
import { clientHeaders, notifyLoginRequired, refreshTokens } from '../api/transport';
import { tokenStore } from '../api/tokenStore';
import { apiFetch, rewriteMediaDeep } from '../endpoints';
import { addAuthToOperation, didAuthError, isGuestBlockedMutation, LOGIN_REQUIRED_CODE, toAuthState, willAuthError, type AuthState } from './authRules';
import { fastCacheConfig } from './fastCacheConfig';
import { fastCacheExchange } from './fastCacheExchange';
import { persistedExchange } from './persistedExchange';
import { requestErrorExchange } from './requestErrorExchange';
import { requestStormExchange } from './requestStormExchange';
import { timingExchange } from './timingExchange';

let authState: AuthState = toAuthState(tokenStore.get().accessToken);
tokenStore.subscribe((accessToken) => {
  authState = toAuthState(accessToken);
});

/** 最近一次 authExchange 初始化拿到的刷新函数（原 refreshUrqlAuth 调它；clearUrqlCache 后重置） */
let latestRefreshAuth: (() => Promise<void>) | null = null;

/** 有登录会话（App 存着刷新令牌 / web 有会话标记）；没有就是游客 */
const hasLoginSession = () => tokenStore.refreshInput() != null;

/** 没登录时请求带的游客令牌；有登录会话时不带（以通行证为准） */
const guestTokenFor = () => (hasLoginSession() ? null : (guestSession.get()?.guestToken ?? null));

/**
 * 原 refreshAuthState：用刷新令牌换新令牌，再同步 authState（失败分类见 refreshTokens）。
 * 本版：没有登录会话时改为领游客身份。走到这里时手上的游客身份要么没有（willAuthError），要么被服务端判作废（didAuthError），
 * 所以先丢掉再领
 */
async function refreshAuthState() {
  await tokenStore.whenReady();
  if (hasLoginSession()) await refreshTokens();
  else {
    if (guestSession.get() != null) guestSession.clear();
    await guestSession.ensure();
  }
  authState = toAuthState(tokenStore.get().accessToken);
}

/**
 * 游客发要登录的 mutation（收藏、关注、评论、发帖……）：不发给服务端，直接回 LOGIN_REQUIRED 错误并弹登录页。
 * 页面上的主要入口另外先拦（app/src/navigation/requireSignIn.ts），这里兜住漏掉的
 */
const guestWriteGuard: Exchange =
  ({ forward }) =>
  (ops$) => {
    const shared = pipe(ops$, share);
    const blocked = (op: Parameters<typeof isGuestBlockedMutation>[0]) => !hasLoginSession() && isGuestBlockedMutation(op);
    const rejected = pipe(
      shared,
      filter(blocked),
      map((op) => {
        notifyLoginRequired();
        return makeResult(op, {
          errors: [{ message: 'Login required', extensions: { code: LOGIN_REQUIRED_CODE } }],
        } as Parameters<typeof makeResult>[1]);
      }),
    );
    return merge([
      rejected,
      forward(
        pipe(
          shared,
          filter((op) => !blocked(op)),
        ),
      ),
    ]);
  };

/** 网络末端：authExchange + fetchExchange（参考版链的后两段） */
function createNetworkTerminal(): Exchange {
  return composeExchanges([
    // 【本版新增】B-04：开发包 EXPO_PUBLIC_REQUEST_TIMING=1 时给每个网络请求计时（生产包透传）
    timingExchange,
    // 【本版新增】不该发生的请求失败统一上报（在鉴权外面：换令牌重试之后仍失败的才算）
    requestErrorExchange,
    // 【本版新增】同一个操作短时间反复发（页面陷进重拉循环）报警
    requestStormExchange,
    // 【本版新增】游客写操作本地拦下（要在 persisted / 鉴权之前，免得为一个不会发的请求先去领身份）
    guestWriteGuard,
    // 【本版新增】KI-77①：生产包只发 persisted document 哈希
    persistedExchange(!__DEV__),
    authExchange(async () => {
      await tokenStore.whenReady();
      authState = toAuthState(tokenStore.get().accessToken);
      latestRefreshAuth = refreshAuthState;
      return {
        addAuthToOperation: (operation) => addAuthToOperation(operation, authState, guestTokenFor()),
        didAuthError: (error, operation) => didAuthError(error, operation, hasLoginSession()),
        willAuthError: (operation) => willAuthError(operation, authState, hasLoginSession(), guestTokenFor()),
        refreshAuth: refreshAuthState,
      };
    }),
    fetchExchange,
  ]);
}

/** C-01：结果里的媒体 URL 换成当前媒体域名（缓存和网络结果都经过这里） */
const mediaOriginExchange: Exchange =
  ({ forward }) =>
  (ops$) =>
    pipe(
      forward(ops$),
      map((result) => {
        const data: unknown = rewriteMediaDeep(result.data);
        return data === result.data ? result : { ...result, data };
      }),
    );

function createUrqlClient() {
  return new Client({
    url: API_URL,
    exchanges: [mediaOriginExchange, fastCacheExchange(fastCacheConfig), createNetworkTerminal()],
    // C-01：发往主地址的请求换到地址池当前地址，并回报成败（data/endpoints）
    fetch: apiFetch as unknown as typeof globalThis.fetch,
    preferGetMethod: false,
    fetchOptions: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...clientHeaders() },
    },
  });
}

type ClientSnapshot = { client: Client; version: number };
let snapshot: ClientSnapshot | null = null;
const listeners = new Set<() => void>();

/** 原 getUrqlClientSnapshot：带版本号，clearUrqlCache 后版本 +1（Provider 据此换客户端） */
export function getUrqlClientSnapshot(): ClientSnapshot {
  snapshot ??= { client: createUrqlClient(), version: 0 };
  return snapshot;
}

/** 原 getUrqlClient */
export function getUrqlClient(): Client {
  return getUrqlClientSnapshot().client;
}

/** 原 subscribeToUrqlClientChanges */
export function subscribeToUrqlClientChanges(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** m1708 clearGraphcacheStorage：删旧版 graphcache 离线持久化留下的键 */
function clearGraphcacheStorage() {
  const storage = getStorage('graphcache');
  for (const key of storage.getAllKeys()) {
    if (key.startsWith('gc:')) storage.remove(key);
  }
  storage.remove('graphcache-data');
  storage.remove('graphcache-metadata');
}

/** 原 clearUrqlCache：清存储残留、重建客户端（内存缓存一起丢弃）、通知订阅方；登出时调用 */
export function clearUrqlCache() {
  clearGraphcacheStorage();
  latestRefreshAuth = null;
  const version = (snapshot?.version ?? 0) + 1;
  snapshot = { client: createUrqlClient(), version };
  for (const listener of listeners) listener();
}

/** 原 refreshUrqlAuth：用最近一次 authExchange 的刷新函数主动刷新令牌（没有初始化过就什么都不做） */
export async function refreshUrqlAuth() {
  if (latestRefreshAuth) await latestRefreshAuth();
}
