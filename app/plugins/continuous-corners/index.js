// 本版自有（参考版没有对应模块）。连续曲率圆角（iOS cornerCurve = .continuous 的同款曲线）接到安卓渲染上，规则见 app/AGENTS.md「圆角」。
// RN 的 borderCurve 只在 iOS 生效，安卓上所有圆角最终都落到 Path.addRoundRect / Canvas.drawRoundRect / Outline.setRoundRect。
// 本插件在构建时把 React Native、Fresco、expo-image 里这三个调用改写成 ContinuousCorners 的同名静态方法，业务代码照常写 borderRadius。
//   corners-gradle-plugin/  构建期改写（AGP instrumentation + ASM），插件 id quirk.continuous-corners
//   android/                运行时曲线实现 com.uniiapp.quirk.corners.ContinuousCorners
// android/ 是 prebuild 生成的，所以走配置插件往 settings.gradle / app/build.gradle 里加。改原生 → 要重打安装包，热更新带不过去。
/* global require, module */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- 配置插件由 expo CLI 以 CommonJS 加载
const { withSettingsGradle, withAppBuildGradle } = require('expo/config-plugins');

const INCLUDE = `  includeBuild(new File(rootDir, "../plugins/continuous-corners/corners-gradle-plugin").absolutePath)`;
const APPLY = `plugins {\n  id("quirk.continuous-corners")\n}\n`;

module.exports = function withContinuousCorners(config) {
  config = withSettingsGradle(config, (cfg) => {
    const src = cfg.modResults.contents;
    if (!src.includes('plugins/continuous-corners/corners-gradle-plugin')) {
      if (!src.includes('pluginManagement {')) throw new Error('withContinuousCorners：settings.gradle 里没有 pluginManagement');
      cfg.modResults.contents = src.replace('pluginManagement {', `pluginManagement {\n${INCLUDE}`);
    }
    return cfg;
  });
  return withAppBuildGradle(config, (cfg) => {
    const src = cfg.modResults.contents;
    if (!src.includes('quirk.continuous-corners')) cfg.modResults.contents = APPLY + src;
    return cfg;
  });
};
