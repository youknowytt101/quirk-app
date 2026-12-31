/**
 * 登录失败分类（m3630 classifyLoginError + 文案表），m3629 登录页：setLocalError(t(LOGIN_ERROR_MESSAGE_KEYS[classifyLoginError(error)]))。
 *
 * 参考版判断顺序：
 * 1. 没有错误对象 → requestFailed
 * 2. 任一 GraphQL 错误 extensions.detail === 'ACCOUNT_SUSPENDED' → accountSuspended
 * 3. 任一 extensions.code 属 AUTHENTICATION / UNAUTHENTICATED → invalidCredentials
 * 4. 一个 code 都没有且 HTTP 401 → invalidCredentials
 * 5. 其余 → requestFailed
 * sessionPersistenceFailed 只在表里（登录成功但会话写入失败时用），分类函数不返回。
 */
import type { GraphQLErrorItem } from './apiError';

export type LoginErrorKind = 'accountSuspended' | 'invalidCredentials' | 'requestFailed' | 'sessionPersistenceFailed';

export const LOGIN_ERROR_MESSAGE_KEYS: Record<LoginErrorKind, string> = {
  accountSuspended: 'auth.accountSuspended',
  invalidCredentials: 'auth.loginFailed',
  requestFailed: 'auth.unableToSignIn',
  sessionPersistenceFailed: 'auth.unableToSignInSession',
};

const AUTHENTICATION_CODES = ['AUTHENTICATION', 'UNAUTHENTICATED'];
const ACCOUNT_SUSPENDED_DETAIL = 'ACCOUNT_SUSPENDED';

type LoginErrorLike = { graphQLErrors?: readonly GraphQLErrorItem[]; status?: number } | null | undefined;

/** 原 getErrorExtensions：取各 GraphQL 错误 extensions[key]，只留字符串 */
function extensionValues(error: NonNullable<LoginErrorLike>, key: string): string[] {
  return (error.graphQLErrors ?? []).map((g) => g.extensions?.[key]).filter((v): v is string => typeof v === 'string');
}

export function classifyLoginError(error: LoginErrorLike): Exclude<LoginErrorKind, 'sessionPersistenceFailed'> {
  if (error == null) return 'requestFailed';
  if (extensionValues(error, 'detail').includes(ACCOUNT_SUSPENDED_DETAIL)) return 'accountSuspended';
  const codes = extensionValues(error, 'code');
  if (codes.some((code) => AUTHENTICATION_CODES.includes(code))) return 'invalidCredentials';
  if (codes.length === 0 && error.status === 401) return 'invalidCredentials';
  return 'requestFailed';
}
