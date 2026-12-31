// 只给安卓用的配置插件（2026-12-30，iOS 版）：参数是插件名列表，照常应用，再把它们挂在 iOS 工程上的改动撤掉。
// Firebase 两个包在本版只为安卓打包留着（JS 没有引用），iOS 上要 GoogleService-Info.plist 和静态 framework，一个都用不上；
// 原生库在 iOS 上不链接见 package.json 的 expo.autolinking.ios.exclude，两处名单要一致。
/* global require, module */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- 配置插件由 expo CLI 以 CommonJS 加载
const { withPlugins } = require('expo/config-plugins');

module.exports = function withAndroidOnly(config, plugins) {
  const { infoPlist, entitlements } = config.ios ?? {};
  const before = { mods: { ...config.mods?.ios }, infoPlist: { ...infoPlist }, entitlements: { ...entitlements } };
  const next = withPlugins(config, plugins);
  if (next.mods?.ios) next.mods.ios = before.mods;
  if (next.ios) {
    next.ios.infoPlist = before.infoPlist;
    next.ios.entitlements = before.entitlements;
  }
  return next;
};
