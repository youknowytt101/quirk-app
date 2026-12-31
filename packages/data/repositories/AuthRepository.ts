import type { LoginInput, LoginResult, ResetPasswordResult, SignupInput, SignupResult, UsernameStatus } from '../models/auth';

/** 注册 / 登录。切换真实接口时只换实现，不动页面。 */
export interface AuthRepository {
  /**
   * 入口页「创建账号」：Register 建号拿令牌 → UpdateProfile 写显示名（和邮箱）→ Onboard 认领用户名、标记注册完成。
   * 中途失败时建好的号留在 signupSession 里，再提交从 UpdateProfile 接着走，不重复建号。失败不往外抛
   */
  signUp(input: SignupInput): Promise<SignupResult>;
  login(input: LoginInput): Promise<LoginResult>;
  /**
   * 忘记密码发重置邮件（m3629 handleSendPasswordReset → RequestPasswordReset；
   * m3631 buildPasswordResetInput：含 '@' 传 { email }，否则 { username }；isPasswordResetAccepted：success 且无 error）。
   * 返回服务端是否受理
   */
  requestPasswordReset(identifier: string): Promise<boolean>;
  /**
   * 凭邮件链接里的 token 设新密码（m2272 → ResetPassword{ token, newPassword }）。
   * 失败不往外抛：链接无效 / 过期 → onboarding.resetPassword.errors.expired；密码太短 → errors.passwordTooShort；其余 errors.pleaseTryAgain
   */
  resetPassword(token: string, newPassword: string): Promise<ResetPasswordResult>;
  getUsernameStatus(username: string): Promise<UsernameStatus>;
  /** 按显示名给几个可用的用户名（入口页没手动改过用户名时自动填第一个） */
  suggestUsernames(fullName: string): Promise<string[]>;
  /**
   * 本版新增（BACKEND_INTEGRATION_PLAN A-4）：通知服务端吊销当前设备的刷新令牌（参考版 Logout mutation）。
   * 失败抛错；调用方失败也照样清本地登录状态
   */
  logout(): Promise<void>;
}
