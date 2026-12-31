// prebuild 会把 android/gradle.properties 重置成默认的 -Xmx2048m / MaxMetaspaceSize=512m，
// 冷构建 release 包时 Kotlin ksp 会因 Metaspace 不够失败（2026-11-20 装 expo-updates 后重编踩到）。这里固定成 4g / 1g。
// expo.android.cmakeObjectPathMax=0：Expo 58 起默认把 CMAKE_OBJECT_PATH_MAX 设成 1024，等于关掉 CMake 对超长目标路径的缩短；
// Reanimated 4.8 的 codegen 源文件在工程目录外，目标路径会带上整条绝对路径（280+ 字符），Windows 上 ninja 建不出目录。
// 设 0 = 用 CMake 自己的上限（Windows 250），超长的目录名换成哈希。
/* global require, module */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- 配置插件由 expo CLI 以 CommonJS 加载
const { withGradleProperties } = require('expo/config-plugins');

const JVM_ARGS = '-Xmx4096m -XX:MaxMetaspaceSize=1024m -XX:+HeapDumpOnOutOfMemoryError -Dfile.encoding=UTF-8';

const PROPS = { 'org.gradle.jvmargs': JVM_ARGS, 'expo.android.cmakeObjectPathMax': '0' };

module.exports = function withGradleJvmArgs(config) {
  return withGradleProperties(config, (cfg) => {
    const props = cfg.modResults.filter((p) => !(p.type === 'property' && p.key in PROPS));
    for (const [key, value] of Object.entries(PROPS)) props.push({ type: 'property', key, value });
    cfg.modResults = props;
    return cfg;
  });
};
