/**
 * 直发通道（不经 urql）：请求头常量与令牌刷新（m1398 CLIENT_HEADERS，本版改成函数 clientHeaders()；m1400 refreshSessionTokens）。
 * 从 graphqlClient.ts 拆出（S7-1 复查）：urql/client.ts 要用这里的头和 refreshTokens，graphqlClient.ts 的 gql() 又要用 urql，
 * 放在一个文件里会形成 client → graphqlClient → urql/mutation → client 的循环依赖（Metro Require cycle 警告）。
 *
 * fetch 与参考版一致用 react-native-nitro-fetch（m1401，见 data/urql/fetch.ts）：
 *
 * - POST {API_URL}，body { query, variables }
 * - 头：Content-Type / User-Agent / x-client-name / x-client-version: "版本 (构建号)"（m1398 CLIENT_HEADERS，本版 clientHeaders()）
 * - 访问令牌过期：用 RefreshAccessToken({ input: { refreshToken } }) 换一对新令牌（m1400 refreshAccessTokenForRetry）
 *
 * 本版改动（BACKEND_INTEGRATION_PLAN A-2 / A-3）：
 * - 请求头不再冒充参考版客户端：UA 是 Quirk/…，x-client-name 是 quirk-android（端点已是自有后端，A-1）
 * - 每个请求有超时（urql/fetch fetchWithTimeout）
 * - 刷新令牌被服务端拒绝（终止性失败）或根本没有刷新令牌时，通知 onAuthFailure（宿主接到会话登出，app/src/platform/hostBindings.ts），
 *   原先只清令牌、会话仍是登录态，所有页面一直报错
 */
import { getClientInfo } from '@quirk/core/clientInfo';
import { API_URL } from '@quirk/core/dataSource';
import { RefreshAccessTokenDocument, StartGuestSessionDocument } from './documents';
import { tokenStore } from './tokenStore';
import { apiFetch } from '../endpoints';
import { ApiError, type GraphQLErrorItem } from './apiError';

/**
 * 开发包直连线上后端时跳过 persisted 白名单的钥匙（服务端 DEV_QUERY_KEY）。只在开发包里带，
 * 值放 app/.env.development.local（不进仓库）；发布包 / 热更新用 .env.production，不会有它。
 * 不看 __DEV__：metro 生产模式（npm run dev -- --prod，--no-dev）下 __DEV__ 为 false，但仍读 .env.development*，也要带
 */
const DEV_QUERY_KEY = process.env.EXPO_PUBLIC_DEV_QUERY_KEY || undefined;

/**
 * 每个请求都带的头。客户端名、版本、UA 由宿主设置（@quirk/core/clientInfo）：
 * 安卓 quirk-android + 自定义 User-Agent；web（2026-12-10）quirk-web、不带 User-Agent
 * （浏览器禁止脚本设置这个头，设了会报错并被忽略，服务端看到的是浏览器自己的 UA）。
 * 宿主启动时才设置身份，所以每次现取，不在模块加载时算好。
 */
export function clientHeaders(): Record<string, string> {
  const client = getClientInfo();
  return {
    'x-client-name': client.name,
    'x-client-version': client.version,
    ...(client.userAgent ? { 'User-Agent': client.userAgent } : null),
    ...(DEV_QUERY_KEY ? { 'x-dev-query-key': DEV_QUERY_KEY } : null),
  };
}

/** 登录失效（刷新令牌被拒或没有刷新令牌）时的回调；宿主设成会话登出（app/src/platform/hostBindings.ts） */
let authFailureHandler: (() => void) | null = null;

export function setAuthFailureHandler(handler: (() => void) | null) {
  authFailureHandler = handler;
}

function notifyAuthFailure() {
  authFailureHandler?.();
}

type Raw<T> = { data?: T | null; errors?: GraphQLErrorItem[] };

async function post<T>(query: string, variables: object | undefined, token: string | null): Promise<{ status: number; body: Raw<T> }> {
  // 启动时 config/dataSource 已经拦过；这里再挡一次，保证没有端点时绝不发请求
  if (API_URL == null) throw new ApiError('API endpoint not configured (EXPO_PUBLIC_API_URL)', 'network');
  let res: Response;
  try {
    res = await apiFetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...clientHeaders(),
        ...(token ? { Authorization: `Bearer ${token}` } : null),
      },
      body: JSON.stringify({ query, variables: variables ?? {} }),
    });
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError') throw new ApiError(e.message, 'timeout');
    throw new ApiError(e instanceof Error ? e.message : 'Network request failed', 'network');
  }
  let body: Raw<T> = {};
  try {
    body = (await res.json()) as Raw<T>;
  } catch {
    // 非 JSON 响应：交给下面按 HTTP 状态处理
  }
  return { status: res.status, body };
}

/** 游客做了要登录的事（写操作）时的回调；宿主设成弹登录页（app/src/navigation/requireSignIn.ts） */
let loginRequiredHandler: (() => void) | null = null;

export function setLoginRequiredHandler(handler: (() => void) | null) {
  loginRequiredHandler = handler;
}

export function notifyLoginRequired() {
  loginRequiredHandler?.();
}

/**
 * 领一个游客身份（server/src/modules/identity/guests.ts）。直发、不带令牌（urql 的鉴权要等它才能给请求加头）；
 * 失败返回 null，下次请求再试
 */
export async function requestGuestSession(): Promise<{ guestId: string; guestToken: string } | null> {
  type Body = { auth: { startGuestSession: { guestId: string; guestToken: string } | null } };
  try {
    const { status, body } = await post<Body>(StartGuestSessionDocument, {}, null);
    if (status < 200 || status >= 300 || body.errors?.length) return null;
    return body.data?.auth?.startGuestSession ?? null;
  } catch {
    return null;
  }
}

let refreshing: Promise<boolean> | null = null;

/**
 * 用刷新令牌换一对新令牌（m1400 refreshSessionTokens + m1399 rotateAccessTokenWithRefreshToken / isTerminalRefreshFailure）。
 * 并发调用共用同一次刷新。失败分两类：
 * - 终止性（原 RefreshSessionGraphQLError / IncompleteRefreshSessionError / RefreshSessionRequestError 且 HTTP 400·401·403）：清掉令牌
 * - 其他（网络错误、5xx）：保留令牌，下次再试
 * urql 鉴权（data/urql/client.ts refreshAuthState）用这一份；S7-1 起仓库层 gql() 也经 urql，不再自己重试。
 * 待确认：参考版没有刷新令牌时是否清令牌（refreshAuthState 生成器分支没完全还原），这里不清、直接返回 false。
 */
export async function refreshTokens(): Promise<boolean> {
  // App 是存着的刷新令牌；web 版刷新令牌在 httpOnly cookie 里，这里是空串（tokenStore.web.ts）
  const refreshToken = tokenStore.refreshInput();
  if (refreshToken == null) {
    // 本版（A-3）：没有刷新令牌还要发需要登录的请求，说明会话已经失效
    notifyAuthFailure();
    return false;
  }
  // withRefreshLock：web 版多个标签页共用一个刷新 cookie，跨标签页排队刷新（同时刷新会被服务端当成重复使用、整组吊销）
  refreshing ??= tokenStore.withRefreshLock(async () => {
    try {
      type RefreshBody = { auth: { refreshAccessToken: { accessToken?: string | null; refreshToken?: string | null } | null } };
      let response: { status: number; body: Raw<RefreshBody> };
      try {
        response = await post<RefreshBody>(RefreshAccessTokenDocument, { input: { refreshToken } }, null);
      } catch {
        return false;
      }
      const { status, body } = response;
      const terminalStatus = status === 400 || status === 401 || status === 403;
      if (body.errors?.length || terminalStatus) {
        tokenStore.clear();
        notifyAuthFailure();
        return false;
      }
      if (status < 200 || status >= 300) return false;
      const pair = body.data?.auth?.refreshAccessToken;
      if (!pair || !tokenStore.acceptsPair(pair)) {
        tokenStore.clear();
        notifyAuthFailure();
        return false;
      }
      tokenStore.set({ accessToken: pair.accessToken!, refreshToken: pair.refreshToken ?? null });
      return true;
    } finally {
      refreshing = null;
    }
  });
  return refreshing;
}
