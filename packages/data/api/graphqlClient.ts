/**
 * 仓库层的 GraphQL 请求入口 gql()，以及令牌刷新（m1400）。
 *
 * S7-1 起 gql() 经 urql Client 发（data/urql/client.ts，m1705；链 [fastCacheExchange, authExchange, fetchExchange]），
 * 和参考版一致：参考版除 m1400 令牌刷新、m1762 上传外，所有查询 / mutation 都经 m1705
 * （m1362 的 use*Mutation / 查询 Document 都基于 m1363 urql 的 useMutation / useQuery）。
 * 查询按 network-only 发（保持仓库层「每次调用都请求」的旧行为，结果照样写进 fastCacheExchange），mutation 走 m1721 的 optimistic / updates。
 * 令牌：authExchange 加 Authorization、didAuthError 后用 refreshTokens 换令牌重试（见 data/urql/authRules.ts）。
 *
 * 直连（不经 urql）的只剩 refreshTokens 里的 RefreshAccessToken（m1400 refreshSessionTokens 也是直发），代码在 transport.ts：
 * fetch 与参考版一致用 react-native-nitro-fetch（m1401，见 data/urql/fetch.ts）：
 *
 * - POST {API_URL}，body { query, variables }
 * - 头：Content-Type / User-Agent / x-client-name / x-client-version: "版本 (构建号)"（m1398 CLIENT_HEADERS，本版 clientHeaders()；本版不再冒充参考版，见 transport.ts）
 *       登录后带 Authorization: Bearer <accessToken>
 * - 访问令牌过期：用 RefreshAccessToken({ input: { refreshToken } }) 换一对新令牌后重试一次（m1400 refreshAccessTokenForRetry）
 *
 * 待确认：参考版判断「令牌过期」的具体错误码没有逆出来，这里按 HTTP 401 或
 * graphQLErrors[].extensions.code === 'UNAUTHENTICATED' 处理。
 */
import { API_URL } from '@quirk/core/dataSource';
import { tokenStore } from './tokenStore';
import { mutateOnce } from '../urql/mutation';
import { queryOnce } from '../urql/query';
import { ApiError, isMutationDocument, toApiError } from './apiError';

export { ApiError, type GraphQLErrorItem } from './apiError';
// 请求头与令牌刷新在 transport.ts（避免与 urql/client.ts 循环依赖）；旧引用方从这里取的照旧可用
export { clientHeaders, refreshTokens, setAuthFailureHandler } from './transport';

export async function gql<TData, TVars extends object = Record<string, unknown>>(document: string, variables?: TVars): Promise<TData> {
  // 冷启后令牌是从 expo-secure-store 异步读出来的，等水合完再发请求（见 tokenStore；authExchange 初始化也会等）
  await tokenStore.whenReady();
  // 启动时 config/dataSource 已经拦过；这里再挡一次，保证没有端点时绝不发请求
  if (API_URL == null) throw new ApiError('API endpoint not configured (EXPO_PUBLIC_API_URL)', 'network');
  const vars = (variables ?? {}) as Record<string, unknown>;
  try {
    return isMutationDocument(document) ? await mutateOnce<TData>(document, vars) : await queryOnce<TData>(document, vars);
  } catch (e) {
    throw toApiError(e);
  }
}

/** 参考版没有对应 GraphQL 接口的功能（例如 RevenueCat 订阅、随包内容），API 实现调用时抛这个 */
export function notSupported(what: string): never {
  throw new ApiError(`${what}：参考版不走 GraphQL，API 数据源未实现`, 'not-supported');
}
