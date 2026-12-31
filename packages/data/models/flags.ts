/**
 * 远程 Feature Flag（m1383 MAINTENANCE_FLAG_KEYS + m3239 各 useIs*Enabled hook）。
 * 参考版走 OpenFeature + flagd（参考版 flag 服务，m1379），
 * 每个 hook 都带默认值；下面 DEFAULTS 照 m3239 里传给 useBooleanFlagValue 的第二个参数。
 */
export const FEATURE_FLAG_KEYS = {
  MAINTENANCE: 'enable_maintenance',
  MAINTENANCE_ANDROID: 'android_enable_maintenance_page',
  SEARCH_MAINTENANCE: 'enable_search_maintenance',
  SEARCH_DISABLED_ANDROID: 'android_disable_search',
  IMPRESSION_TRACKING_DISABLED: 'android_disable_impression_tracking',
  SEARCH_SHOPPING_DISABLED: 'android_disable_search_shopping',
  RECENTLY_VIEWED_PRODUCTS_DISABLED: 'android_disable_recently_viewed_products',
  EXPERIMENT_FIRST_LANDING: 'android_enable_experiment_first_landing',
  SEARCH_PRODUCTS_TAB: 'android_enable_search_products_tab',
  FOR_YOU_VIEWPORT_ACK: 'android_enable_for_you_viewport_ack',
  FOR_YOU_RETURN_REFRESH_DISABLED: 'android_disable_for_you_return_refresh',
  FOR_YOU_RETURN_REFRESH_SECONDS: 'android_for_you_return_refresh_seconds',
  /** 本版新增（2026-12-06）：开 = 邮箱 + 手机号注册、邮箱登录、找回密码；关（缺省）= 只用用户名 + 密码注册 / 登录 */
  EMAIL_SIGNUP: 'enable_email_signup',
} as const;

export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[keyof typeof FEATURE_FLAG_KEYS];

/** 布尔 flag 的默认值：m3239 里全部是 false（本版加的 enable_email_signup 也是 false） */
export const BOOLEAN_FLAG_DEFAULTS: Record<Exclude<FeatureFlagKey, 'android_for_you_return_refresh_seconds'>, boolean> = {
  enable_maintenance: false,
  android_enable_maintenance_page: false,
  enable_search_maintenance: false,
  android_disable_search: false,
  android_disable_impression_tracking: false,
  android_disable_search_shopping: false,
  android_disable_recently_viewed_products: false,
  android_enable_experiment_first_landing: false,
  android_enable_search_products_tab: false,
  android_enable_for_you_viewport_ack: false,
  android_disable_for_you_return_refresh: false,
  enable_email_signup: false,
};

/** m3239 useForYouReturnRefreshSeconds 的默认值：模块常量 _closure0_slot10 = 600（S6 / F7 核实） */
export const FOR_YOU_RETURN_REFRESH_SECONDS_DEFAULT = 600;
