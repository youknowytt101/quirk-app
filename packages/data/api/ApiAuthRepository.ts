/**
 * 注册 / 登录走参考版 GraphQL（Login / Register / GetUsernameStatus / SuggestUsernames / UpdateProfile / Onboard）。
 * input 字段名见 app/docs/api/input-shapes.txt（从调用点 m3537 取）。
 *
 * 本版 2026-12-06 起注册只有入口页一步（显示名 + 用户名 + 密码），signUp 里按参考版的顺序连着调：
 * Register（建号 + 令牌）→ GetMyProfile（拿用户 id，记进 signupSession）→ UpdateProfile（显示名 / 邮箱）→ Onboard（认领用户名、完成注册）。
 * 性别、兴趣、手机号验证这些步骤已经去掉，服务端对应接口留着给老版本。
 * 2026-12-30 用户要求注册时填出生日期：跟显示名一起在 UpdateProfile 里交，服务端不满 13 岁的不收。
 */
import type { LoginInput, LoginResult, ResetPasswordResult, SignupInput, SignupResult, UsernameStatus } from '../models/auth';
import type { AuthRepository } from '../repositories/AuthRepository';
import { ApiError, gql } from './graphqlClient';
import {
  GetMyProfileDocument,
  GetUsernameStatusDocument,
  LoginDocument,
  LogoutDocument,
  OnboardDocument,
  RegisterDocument,
  RequestPasswordResetDocument,
  ResetPasswordDocument,
  SuggestUsernamesDocument,
  UpdateProfileDocument,
} from './documents';
import { classifyLoginError, LOGIN_ERROR_MESSAGE_KEYS } from './loginError';
import { RESET_PASSWORD_EXPIRED_KEY, resetPasswordErrorKey } from './resetPasswordError';
import { signupErrorResult } from './signupError';
import { mapMeSummary, type MeSummaryData } from './ApiContentRepositories';
import { requireUserId } from './mappers';
import { signupSession } from './signupSession';
import { tokenStore } from './tokenStore';
import { mutateOnce } from '../urql/mutation';

/** 刷新令牌：App 有；web 版在 httpOnly cookie 里，响应体里是 null（tokenStore.web.ts） */
type TokenPair = { accessToken: string; refreshToken: string | null };

/** S7-3f：以下 DTO 类型 / 映射 / 变量构造 */
export type UsernameStatusData = {
  username: { isValid: boolean; isAvailable: boolean; isPremium: boolean; isOffensive: boolean };
};
export type SuggestUsernamesData = { suggestUsernames: { username: string; isPremium: boolean }[] };
export type RequestPasswordResetData = { auth: { requestPasswordReset: { success: boolean } } };

export function mapUsernameStatus({ username: s }: UsernameStatusData): UsernameStatus {
  if (!s.isValid || s.isOffensive) return 'invalid';
  if (!s.isAvailable) return 'unavailable';
  return s.isPremium ? 'premium' : 'available';
}

export function mapSuggestedUsernames(data: SuggestUsernamesData): string[] {
  return data.suggestUsernames.filter((s) => !s.isPremium).map((s) => s.username);
}

export const suggestUsernamesVariables = (fullName: string) => ({ fullName, limit: 4 });
export const requestPasswordResetVariables = (identifier: string) => ({
  input: identifier.includes('@') ? { email: identifier } : { username: identifier },
});
export const loginVariables = (input: LoginInput) => ({ input: { identifier: input.identifier, password: input.password } });
/** 邮箱注册（开关开着）是参考版 Register{ email, password }，用户名最后 Onboard 认领；用户名注册是 Register{ username, password }，建号时就占下 */
export const registerVariables = (input: SignupInput) => ({
  input:
    input.email != null
      ? { email: input.email.trim(), password: input.password }
      : { username: input.username.trim().replace(/^@/, ''), password: input.password },
});
/** m3537 submitSignupInternal：UpdateProfile{ userId, email.trim(), fullName.trim() }；用户名注册没有邮箱，不带 email */
export const signupProfileVariables = (userId: string, input: SignupInput) => {
  const email = input.email?.trim() ?? '';
  return { input: { userId, ...(email.length > 0 ? { email } : {}), fullName: input.fullName.trim(), birthday: input.birthday } };
};
/** m3537 claimUsername：Onboard{ userId, username }（参考版 username 先过 normalizeUsername） */
export const onboardVariables = (userId: string, username: string) => ({ input: { userId, username: username.trim().replace(/^@/, '') } });

export type LogoutData = { auth: { logout: { success: boolean } | null } };

export class ApiAuthRepository implements AuthRepository {
  /** A-4：参考版 Logout mutation（不带参数，靠 Authorization 头认设备）；success 不为真当失败 */
  async logout(): Promise<void> {
    const data = await gql<LogoutData>(LogoutDocument);
    if (data.auth.logout?.success !== true) throw new ApiError('logout failed', 'graphql');
  }

  async signUp(input: SignupInput): Promise<SignupResult> {
    try {
      // 上次已经建好号、后面没走完（断网 / 被杀进程）：接着那个号走；那组令牌已经失效就丢掉，重新建号
      if (signupSession.get() != null) {
        try {
          await this.finishSignup(input);
          return { ok: true };
        } catch (e) {
          if (!(e instanceof ApiError && e.kind === 'unauthenticated')) throw e;
          signupSession.clear();
          tokenStore.clear();
        }
      }
      const data = await gql<{ auth: { register: TokenPair } }>(RegisterDocument, registerVariables(input));
      tokenStore.set(data.auth.register);
      signupSession.set(mapMeSummary(await gql<MeSummaryData>(GetMyProfileDocument)).id);
      await this.finishSignup(input);
      return { ok: true };
    } catch (e) {
      return signupErrorResult(e);
    }
  }

  /** UpdateProfile → Onboard（返回新令牌，带上完成注册后的状态） */
  private async finishSignup(input: SignupInput): Promise<void> {
    const userId = requireUserId();
    await mutateOnce(UpdateProfileDocument, signupProfileVariables(userId, input));
    const data = await mutateOnce<{ auth: { onboard: TokenPair | null } }>(OnboardDocument, onboardVariables(userId, input.username));
    if (data.auth.onboard) tokenStore.set(data.auth.onboard);
  }

  async login(input: LoginInput): Promise<LoginResult> {
    try {
      const data = await gql<{ auth: { login: TokenPair } }>(LoginDocument, loginVariables(input));
      tokenStore.set(data.auth.login);
      return { ok: true };
    } catch (e) {
      // m3629 / m3630：任何失败都分类成文案（不往外抛）
      return { ok: false, messageKey: LOGIN_ERROR_MESSAGE_KEYS[classifyLoginError(e instanceof ApiError ? e : null)] };
    }
  }

  async requestPasswordReset(identifier: string): Promise<boolean> {
    try {
      const data = await gql<RequestPasswordResetData>(RequestPasswordResetDocument, requestPasswordResetVariables(identifier));
      return data.auth.requestPasswordReset.success === true;
    } catch {
      return false;
    }
  }

  async resetPassword(token: string, newPassword: string): Promise<ResetPasswordResult> {
    try {
      const data = await gql<{ auth: { resetPassword: { success: boolean } } }>(ResetPasswordDocument, { input: { token, newPassword } });
      return data.auth.resetPassword.success === true ? { ok: true } : { ok: false, messageKey: RESET_PASSWORD_EXPIRED_KEY };
    } catch (e) {
      return { ok: false, messageKey: resetPasswordErrorKey(e) };
    }
  }

  async getUsernameStatus(username: string): Promise<UsernameStatus> {
    return mapUsernameStatus(await gql<UsernameStatusData>(GetUsernameStatusDocument, { username }));
  }

  async suggestUsernames(fullName: string): Promise<string[]> {
    return mapSuggestedUsernames(await gql<SuggestUsernamesData>(SuggestUsernamesDocument, suggestUsernamesVariables(fullName)));
  }
}
