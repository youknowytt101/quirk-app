/**
 * 注册 / 登录的数据模型。
 * 参考版走它自己的 GraphQL 端点；字段名按参考版的调用点取。
 */

/**
 * 入口页一次提交的注册信息（2026-12-06 起注册只有一页：显示名 + 用户名 + 密码，邮箱注册开关开着时多一个邮箱；
 * 2026-12-30 起加出生日期）。
 * email 为 null = 用户名注册（开关 enable_email_signup 关着，缺省）
 */
export type SignupInput = {
  email: string | null;
  username: string;
  fullName: string;
  password: string;
  /** YYYY-MM-DD */
  birthday: string;
};

/** 不满几岁不能注册（用户协议第 1 条，服务端 AGE_MIN 同一个数） */
export const SIGNUP_MIN_AGE = 13;

/** field：出错的输入框（入口页把错误挂在它下面）；'form' = 不是某一项的问题 */
export type SignupErrorField = 'fullName' | 'email' | 'username' | 'password' | 'birthday' | 'form';

export type SignupResult = { ok: true } | { ok: false; messageKey: string; field: SignupErrorField };

/** m2272 ResetPasswordScreen：messageKey 是失败时副标题显示的文案 key */
export type ResetPasswordResult = { ok: true } | { ok: false; messageKey: string };

export type LoginInput = { identifier: string; password: string };

export type LoginResult =
  | { ok: true }
  /** messageKey：m3630 LOGIN_ERROR_MESSAGE_KEYS（data/api/loginError.ts） */
  | { ok: false; messageKey: string };

export type UsernameStatus = 'available' | 'premium' | 'unavailable' | 'invalid';
