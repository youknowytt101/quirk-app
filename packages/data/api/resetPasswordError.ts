/**
 * ResetPassword 失败 → 重置页副标题文案（m2272：服务端给了错误就提示「链接可能已过期」，没有错误信息同样用这句）。
 * 本版按服务端的 field 再分一档：新密码太短（BAD_USER_INPUT + field newPassword）单独提示；
 * 网络 / 超时 / 限流这类跟链接无关的，提示重试，不说链接过期。
 */
import { ApiError } from './apiError';

export const RESET_PASSWORD_EXPIRED_KEY = 'onboarding.resetPassword.errors.expired';

export function resetPasswordErrorKey(e: unknown): string {
  if (!(e instanceof ApiError) || e.kind !== 'graphql') return 'errors.pleaseTryAgain';
  const ext = e.graphQLErrors[0]?.extensions;
  if (ext?.code === 'BAD_USER_INPUT' && ext.field === 'newPassword') return 'errors.passwordTooShort';
  if (ext?.code === 'RATE_LIMITED') return 'errors.pleaseTryAgain';
  return RESET_PASSWORD_EXPIRED_KEY;
}
