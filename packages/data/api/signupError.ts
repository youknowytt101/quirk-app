/**
 * 注册失败 → 入口页提示（repositories.auth.signUp 用）。
 * 服务端错误的 extensions 带 field（server accounts.ts：用户名 / 邮箱被占是 CONFLICT，格式不对是 BAD_USER_INPUT）；
 * 不是服务端的业务错误（断网、超时、HTTP 错误）一律「请重试」。
 */
import type { SignupResult } from '../models/auth';
import { ApiError } from './apiError';

export function signupErrorResult(e: unknown): SignupResult & { ok: false } {
  if (!(e instanceof ApiError) || e.kind !== 'graphql') return { ok: false, field: 'form', messageKey: 'errors.pleaseTryAgain' };
  const extensions = e.graphQLErrors[0]?.extensions;
  const conflict = extensions?.code === 'CONFLICT';
  switch (extensions?.field) {
    case 'username':
      return { ok: false, field: 'username', messageKey: conflict ? 'onboarding.entry.usernameTaken' : 'onboarding.username.invalid' };
    case 'email':
      return { ok: false, field: 'email', messageKey: conflict ? 'onboarding.entry.emailTaken' : 'onboarding.invalidEmail' };
    case 'password':
      return { ok: false, field: 'password', messageKey: 'errors.passwordTooShort' };
    case 'birthday':
      return { ok: false, field: 'birthday', messageKey: 'onboarding.entry.birthdayRejected' };
    case 'fullName':
      return { ok: false, field: 'fullName', messageKey: 'onboarding.signupFailed' };
    default:
      return { ok: false, field: 'form', messageKey: 'onboarding.signupFailed' };
  }
}
