import type { FeatureFlagKey } from '../models/flags';

/**
 * 远程开关（原 OpenFeature 客户端）。参考版 hook 同步读本地快照，这里也做成同步接口。
 * 组合规则（哪几个 flag 一起决定一个功能）放在下面的派生方法里，照 m3239。
 */
export interface FeatureFlagRepository {
  getBoolean(key: Exclude<FeatureFlagKey, 'android_for_you_return_refresh_seconds'>): boolean;
  getNumber(key: 'android_for_you_return_refresh_seconds'): number;
  /**
   * 本版：拉一次远程开关和最低版本，写进 state/appConfigStore（并存本地快照，下次冷启先用）。
   * 参考版是 OpenFeature provider 自己刷新 + m1359 查 MinimalAppVersion；失败抛错，调用方忽略（继续用旧快照 / 默认值）
   */
  refresh(): Promise<void>;
}

/** m3239 useIsMaintenanceEnabled：enable_maintenance || android_enable_maintenance_page（开关就绪后才算） */
export function isMaintenanceEnabled(flags: FeatureFlagRepository) {
  return flags.getBoolean('enable_maintenance') || flags.getBoolean('android_enable_maintenance_page');
}

/** m3239 useIsSearchMaintenanceEnabled：enable_search_maintenance || android_disable_search */
export function isSearchMaintenanceEnabled(flags: FeatureFlagRepository) {
  return flags.getBoolean('enable_search_maintenance') || flags.getBoolean('android_disable_search');
}

// m3239 还有 useIsSearchProductsTabEnabled / useIsSearchShoppingEnabled（搜索的 Products 标签、Shop 货架），
// 本版 2026-11-18 随原商城去掉商品，派生方法删除；开关键名仍按参考版留在 models/flags

/** m3239 useIsForYouReturnRefreshEnabled：!android_disable_for_you_return_refresh（缺省 false → 开） */
export function isForYouReturnRefreshEnabled(flags: FeatureFlagRepository) {
  return !flags.getBoolean('android_disable_for_you_return_refresh');
}

/** m3239 useForYouReturnRefreshSeconds：android_for_you_return_refresh_seconds，缺省 600 */
export function getForYouReturnRefreshSeconds(flags: FeatureFlagRepository) {
  return flags.getNumber('android_for_you_return_refresh_seconds');
}

/**
 * 本版：enable_email_signup（缺省 false）。开着走邮箱 + 手机号注册、邮箱登录、找回密码；关着只用用户名 + 密码注册 / 登录，
 * 设置页也不显示邮箱 / 手机号。服务端按同一个开关拦注册 / 登录 / 找回密码
 */
export function isEmailSignupEnabled(flags: FeatureFlagRepository) {
  return flags.getBoolean('enable_email_signup');
}
