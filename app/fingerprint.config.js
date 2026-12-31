// expo-updates 的 runtimeVersion 指纹（policy: fingerprint）只收 app.json 和配置插件的 JS。
// plugins/continuous-corners 里的 Java 源码（构建期改写插件 + 运行时圆角曲线）也是原生代码，改了必须换 runtime，
// 否则旧安装包会收到按新原生写的热更新。这里把它们补进指纹（不含 gradle 构建输出）。
/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  extraSources: [
    { type: 'dir', filePath: 'plugins/continuous-corners/android', reasons: ['continuousCorners'] },
    { type: 'dir', filePath: 'plugins/continuous-corners/corners-gradle-plugin/src', reasons: ['continuousCorners'] },
    { type: 'file', filePath: 'plugins/continuous-corners/corners-gradle-plugin/build.gradle', reasons: ['continuousCorners'] },
    { type: 'file', filePath: 'plugins/continuous-corners/corners-gradle-plugin/settings.gradle', reasons: ['continuousCorners'] },
  ],
};
