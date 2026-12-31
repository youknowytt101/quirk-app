/**
 * 仓库层的错误类型与 urql 结果 → ApiError 的换算（纯函数，不依赖原生模块，便于 node 单测）。
 *
 * S7-1：仓库层 gql() 改经 urql Client 发（参考版除 m1400 令牌刷新、m1762 上传外，所有操作都经 m1705 urql Client：
 * m1362 的 66 个 use*Mutation / 87 个查询 Document 都基于 m1363 urql 的 useMutation / useQuery）。
 * 调用方（ApiAuthRepository 的 kind === 'graphql' 判断等）原来认 gql() 抛的 ApiError，
 * 这里把 urql 的 CombinedError 换成同样的分类，保持调用方语义不变：
 * - unauthenticated：HTTP 401，或任一 GraphQL 错误码 UNAUTHENTICATED（与旧 gql() 的 isUnauthenticated 一致）
 * - graphql：有 GraphQL 错误（message 取第一条，同旧 gql()）；或结果 data 为空
 * - http：有网络错误且拿到了非 2xx 响应
 * - timeout：请求超时（本版新增，A-2：urql/fetch 的 RequestTimeoutError，name 'TimeoutError'）
 * - network：其余网络错误
 * - login-required：游客发了要登录的写操作，urql 本地拦下没发出去（2026-12-13 游客浏览，urql/client.ts guestWriteGuard）；
 *   登录页已经弹出来，调用方照常走失败分支；「操作失败」提示由 App 的提示条在登录弹层开着时压住（app/src/state/toastStore.ts showError）
 */

export type GraphQLErrorItem = { message: string; path?: (string | number)[]; extensions?: { code?: string } & Record<string, unknown> };

export type ApiErrorKind = 'network' | 'timeout' | 'http' | 'graphql' | 'unauthenticated' | 'not-supported' | 'login-required';

// 不用参数属性（readonly kind 写在构造参数里）：node 单测是 strip-only 模式，不支持
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly graphQLErrors: GraphQLErrorItem[];

  constructor(message: string, kind: ApiErrorKind, status?: number, graphQLErrors: GraphQLErrorItem[] = []) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.graphQLErrors = graphQLErrors;
  }
}

/** 和 urql/authRules.ts LOGIN_REQUIRED_CODE 一致（这里不引 urql，保持纯函数便于 node 单测） */
const LOGIN_REQUIRED_CODE = 'LOGIN_REQUIRED';

/** Document 文本的第一个操作是不是 mutation（生成的 Document 都以 query / mutation 关键字开头，见 api/documents） */
export function isMutationDocument(document: string): boolean {
  return /^\s*mutation\b/.test(document);
}

type CombinedErrorLike = {
  graphQLErrors?: readonly { message: string; path?: readonly (string | number)[]; extensions?: Record<string, unknown> }[];
  networkError?: Error;
  response?: unknown;
  message?: string;
};

function statusOf(response: unknown): number | undefined {
  if (response == null || typeof response !== 'object' || !('status' in response)) return undefined;
  const status = (response as { status: unknown }).status;
  return typeof status === 'number' ? status : undefined;
}

/** urql 的 CombinedError（或 mutateOnce / queryOnce 抛的「Empty response」）→ ApiError */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const e = (error ?? {}) as CombinedErrorLike;
  const status = statusOf(e.response);
  const graphQLErrors: GraphQLErrorItem[] = (e.graphQLErrors ?? []).map((g) => ({
    message: g.message,
    path: g.path ? [...g.path] : undefined,
    extensions: g.extensions as GraphQLErrorItem['extensions'],
  }));
  if (graphQLErrors.some((g) => g.extensions?.code === LOGIN_REQUIRED_CODE)) return new ApiError('Login required', 'login-required', status, graphQLErrors);
  if (status === 401 || graphQLErrors.some((g) => g.extensions?.code === 'UNAUTHENTICATED')) {
    return new ApiError('Unauthenticated', 'unauthenticated', status, graphQLErrors);
  }
  if (graphQLErrors.length > 0) return new ApiError(graphQLErrors[0].message, 'graphql', status, graphQLErrors);
  if (e.networkError) {
    if (e.networkError.name === 'TimeoutError') return new ApiError(e.networkError.message, 'timeout', status);
    if (status != null && (status < 200 || status >= 300)) return new ApiError(`HTTP ${status}`, 'http', status);
    return new ApiError(e.networkError.message || 'Network request failed', 'network', status);
  }
  if (error instanceof Error && error.message === 'Empty response') return new ApiError('Empty response', 'graphql', status);
  return new ApiError(error instanceof Error ? error.message : 'Network request failed', 'network', status);
}
