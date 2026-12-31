// 关掉安卓默认焦点高亮（2026-12-04 用户定，随 v9 包一起上）：系统退出触摸模式后（接实体键盘、按方向键 / 回车），
// 焦点落到翻页组件 ViewPager2 上，安卓给它叠一层半透明白，首页 / 主页内容区整块变浅灰；返回钮之类也会出灰方块。
// 给应用主题 AppTheme 设 android:defaultFocusHighlightEnabled=false（API 26+；更低版本系统忽略这条，本来也没有这层高亮）。
/* global require, module */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- 配置插件由 expo CLI 以 CommonJS 加载
const { withAndroidStyles } = require('expo/config-plugins');

const ITEM = 'android:defaultFocusHighlightEnabled';

module.exports = function withNoFocusHighlight(config) {
  return withAndroidStyles(config, (cfg) => {
    const styles = cfg.modResults.resources.style ?? [];
    const appTheme = styles.find((s) => s.$.name === 'AppTheme');
    if (appTheme == null) throw new Error('withNoFocusHighlight：styles.xml 里没有 AppTheme');
    appTheme.item = (appTheme.item ?? []).filter((i) => i.$.name !== ITEM);
    appTheme.item.push({ $: { name: ITEM }, _: 'false' });
    return cfg;
  });
};
