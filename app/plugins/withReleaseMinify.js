// release 包开 R8（代码压缩 + 混淆）和资源压缩（2026-11-26 用户要求，提高静态分析成本）。
// android/ 是 prebuild 生成的，直接改 gradle.properties 下次 prebuild 会被冲掉，所以走配置插件。
// 只影响 release 构建；开发包（debug）不受影响。
// 反射用到的类被 R8 删掉 / 改名只会在 release 包里崩：缺的 keep 规则补进 plugins/proguard-extra.pro（会追加到 proguard-rules.pro）。
// 混淆映射表：android/app/build/outputs/mapping/release/mapping.txt，release.mjs 会拷到 dist/ 和 APK 放一起，原生崩溃栈靠它还原。
/* global require, module, __dirname */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- 配置插件由 expo CLI 以 CommonJS 加载
const { withGradleProperties, withDangerousMod } = require('expo/config-plugins');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('path');

const PROPS = {
  'android.enableMinifyInReleaseBuilds': 'true',
  'android.enableShrinkResourcesInReleaseBuilds': 'true',
};
const MARK = '# --- plugins/proguard-extra.pro ---';

module.exports = function withReleaseMinify(config) {
  config = withGradleProperties(config, (cfg) => {
    const props = cfg.modResults.filter((p) => !(p.type === 'property' && p.key in PROPS));
    for (const [key, value] of Object.entries(PROPS)) props.push({ type: 'property', key, value });
    cfg.modResults = props;
    return cfg;
  });
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const extra = path.join(__dirname, 'proguard-extra.pro');
      const target = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      if (fs.existsSync(extra) && fs.existsSync(target)) {
        const current = fs.readFileSync(target, 'utf8');
        if (!current.includes(MARK)) fs.writeFileSync(target, `${current.trimEnd()}\n\n${MARK}\n${fs.readFileSync(extra, 'utf8')}`);
      }
      return cfg;
    },
  ]);
};
