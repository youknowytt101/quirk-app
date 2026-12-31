/**
 * 账户资料（m2882 useAccountDetails 读写的字段）。
 * 参考版走 GraphQL：读 profile 的 email / phoneNumber / birthday / countryCode，
 * 存的时候连同 fullName、bio、socialLinks 一起回传；这里只建模账户页用到的部分。
 */
export type AccountDetails = {
  /** 本版用户名注册的账号没有邮箱 */
  email: string | null;
  phoneNumber: string | null;
  /** "YYYY-MM-DD" */
  birthday: string | null;
  /** ISO 3166-1 两位国家码 */
  countryCode: string | null;
};

export type AccountDetailsInput = {
  /** null = 不改邮箱（用户名注册模式下账号信息页不显示邮箱） */
  email: string | null;
  /** "YYYY-MM-DD"；没填为 null */
  birthday: string | null;
  countryCode: string | null;
};

/** m2882 / m3025 的返回：didSave 为 true 时页面返回上一页，否则把 error 弹成提示 */
export type SaveResult = { didSave: true } | { didSave: false; error: string | null };

export type UpdatePasswordInput = { password: string; newPassword: string };

/**
 * 注销账号（2026-12-06 起输密码当场删，不再发邮件）。失败原因：密码不对 / 尝试太多次被限流 / 其他（网络等）
 */
export type AccountDeletionResult = { ok: true } | { ok: false; reason: 'wrongPassword' | 'rateLimited' | 'other' };

/** 社交账号（m2965 socialLinks；接口字段名 twitter / tikTok，表单里叫 x / tiktok） */
export type SocialLinks = {
  instagram: string;
  twitter: string;
  tikTok: string;
  spotify: string;
  /** 微信号（本版自有） */
  wechat: string;
  /** 2026-11-25 本版加：Facebook / Telegram 用户名，QQ 号，与你账号 */
  facebook: string;
  telegram: string;
  qq: string;
  yuni: string;
};

/** 编辑资料页读写的字段（m2965 useEditProfile 的 profile） */
export type EditableProfile = {
  username: string;
  fullName: string;
  bio: string;
  websiteUrl: string;
  socialLinks: SocialLinks;
};

/** m2965 saveProfile 的返回：改用户名失败单独标出来，页面把错误挂在用户名下面 */
export type SaveProfileResult =
  { success: true } | { success: false; reason: 'username_update_failed'; errorMessage: string | null } | { success: false; reason?: undefined };
