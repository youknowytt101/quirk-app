/**
 * urql 鉴权规则（纯函数，不依赖原生模块，便于 node 单测）。
 * - m1718：getOperationName / isAuthOperation / isAuthRejectionResponse
 * - m1705 authExchange 配置里的 addAuthToOperation / didAuthError / willAuthError（hbc #43445–#43447）
 */
import { makeOperation, type CombinedError, type Operation } from '@urql/core';

/** 登录 / 注册等本身不需要令牌的操作（m1718 集合；本版加领游客身份 StartGuestSession） */
export const AUTH_OPERATION_NAMES = new Set(['Login', 'Logout', 'MinimalAppVersion', 'Onboard', 'RefreshAccessToken', 'Register', 'StartGuestSession']);

/**
 * 游客（没登录，2026-12-13）也能发的 mutation：登录注册找回密码，和浏览埋点（推荐按游客身份学口味，登录时并进账号）。
 * 其余 mutation 都是要登录的写操作：游客发出时在本地拦下、弹登录页（client.ts guestWriteGuard），不发给服务端
 */
export const GUEST_MUTATION_NAMES = new Set([
  'Login',
  'Register',
  'StartGuestSession',
  'RefreshAccessToken',
  'RequestPasswordReset',
  'ResetPassword',
  'ViewElement',
  'RecordElementEvent',
  'RecordImpressions',
  'AcknowledgeForYouViewed',
  'ReportFeedLoad',
  // 漫画阅读页 / 游廊点开计浏览量（2026-12-19）
  'RecordGameView',
  // 玩家游戏：正式局游客也能开、续令牌、结束（服务端 modules/games/play.ts 按游客身份记；预览局服务端自己要登录）
  'StartGameSession',
  'RefreshGameSession',
  'EndGameSession',
  'GameLoaded',
  // 游客能用 AI，也要能举报 AI 的回答（2026-12-30，服务端 modules/assistant/answerReports.ts）
  'ReportAssistantMessage',
]);

/** 服务端说游客令牌作废（签名不对，server lib/errors.ts guestTokenInvalid）时的 extensions.detail */
export const GUEST_TOKEN_INVALID = 'GUEST_TOKEN_INVALID';

/** 游客写操作被本地拦下时结果里的错误码（仓库层 / 页面据此不弹「操作失败」，登录页已经弹出来了） */
export const LOGIN_REQUIRED_CODE = 'LOGIN_REQUIRED';

/** 游客发出要登录的 mutation */
export function isGuestBlockedMutation(operation: Operation) {
  if (operation.kind !== 'mutation') return false;
  const name = getOperationName(operation);
  return name == null || !GUEST_MUTATION_NAMES.has(name);
}

export type AuthState = { token: string } | null;

/** m1718 getOperationName：第一个操作定义的名字 */
export function getOperationName(operation: Operation): string | null {
  for (const definition of operation.query.definitions) {
    if (definition.kind === 'OperationDefinition') return definition.name?.value ?? null;
  }
  return null;
}

/** 原 isAuthOperation */
export function isAuthOperation(operation: Operation) {
  const name = getOperationName(operation);
  return name != null && AUTH_OPERATION_NAMES.has(name);
}

/** 原 isAuthRejectionResponse：HTTP 401 / 403 */
export function isAuthRejectionResponse(response: unknown) {
  if (response == null || typeof response !== 'object' || !('status' in response)) return false;
  const status = (response as { status: unknown }).status;
  return typeof status === 'number' && (status === 401 || status === 403);
}

/** 原 syncAuthTokenFn：非空令牌才算登录态 */
export function toAuthState(token: string | null | undefined): AuthState {
  return token != null && token.length > 0 ? { token } : null;
}

/**
 * 原 addAuthToOperation：在 fetchOptions.headers 上加 Authorization: Bearer <token>（没有令牌就不加）。
 * 本版：没登录时带游客身份 x-guest-token（guestToken 由调用方只在没有登录会话时给）
 */
export function addAuthToOperation(operation: Operation, authState: AuthState, guestToken: string | null = null): Operation {
  const fetchOptions = typeof operation.context.fetchOptions === 'function' ? operation.context.fetchOptions() : operation.context.fetchOptions || {};
  const headers: Record<string, string> = { ...(fetchOptions.headers as Record<string, string> | undefined) };
  if (authState?.token != null) headers.Authorization = `Bearer ${authState.token}`;
  else if (guestToken != null) headers['x-guest-token'] = guestToken;
  return makeOperation(operation.kind, operation, {
    ...operation.context,
    fetchOptions: { ...fetchOptions, headers },
  });
}

/**
 * 原 didAuthError：登录类操作不算；HTTP 401 / 403，或 GraphQL 错误码 UNAUTHENTICATED / AUTHENTICATION。
 * 本版：游客（没有登录会话）只在服务端说游客令牌作废时算（client.ts refreshAuthState 丢掉旧身份重新领，换 JWT_SECRET 后能自己恢复）；
 * 游客发了只给登录用户的查询，重新领也没用，不算（错误照常交给页面，也不换身份丢口味）
 */
export function didAuthError(error: CombinedError, operation: Operation, hasLoginSession = true) {
  if (isAuthOperation(operation)) return false;
  if (!hasLoginSession) return error.graphQLErrors.some((e) => e.extensions?.detail === GUEST_TOKEN_INVALID);
  if (isAuthRejectionResponse(error.response)) return true;
  return error.graphQLErrors.some((e) => e.extensions?.code === 'UNAUTHENTICATED' || e.extensions?.code === 'AUTHENTICATION');
}

/**
 * 原 willAuthError：登录类操作不算；没有令牌就先刷新再发。
 * 本版：有登录会话但内存里没有通行证（冷启、web 刷新页面）→ 先刷新；没登录 → 没有游客身份就先领一个（client.ts refreshAuthState）
 */
export function willAuthError(operation: Operation, authState: AuthState, hasLoginSession = true, guestToken: string | null = null) {
  if (isAuthOperation(operation)) return false;
  if (authState?.token != null) return false;
  return hasLoginSession || guestToken == null;
}
