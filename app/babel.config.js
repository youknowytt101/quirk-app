/**
 * web 构建：unistyles 在 web 上把样式编译成 CSS class，只有经它 babel 插件处理过的组件才认得样式表对象。
 * 页面里把 unistyles 样式直接传给第三方组件的（手势库 Pressable 的 web 按钮是 node_modules 里的普通 View），
 * 要把那些目录加进 autoProcessPaths。安卓上 unistyles 走 C++ 影子树，不需要，也不改原生构建的产物。
 */
const WEB_UNISTYLES_PATHS = ['react-native-gesture-handler/lib/module/components'];

module.exports = function (api) {
  // api.caller 同时把平台计入 babel 缓存键（不能再用 api.cache(true)）
  const platform = api.caller((caller) => caller?.platform);
  const isWeb = platform === 'web';
  return {
    presets: ['babel-preset-expo'],
    // 圆角曲线只补在自己的代码上（src/），见 babel/continuousCorners.js
    overrides: platform === 'ios' ? [{ test: /[\\/]app[\\/]src[\\/]/, plugins: ['./babel/continuousCorners'] }] : [],
    plugins: [
      // unistyles 3 需要 babel 插件把 StyleSheet.create 编译成 C++ 侧可追踪的样式
      ['react-native-unistyles/plugin', { root: 'src', ...(isWeb ? { autoProcessPaths: WEB_UNISTYLES_PATHS } : null) }],
      // Reanimated 4 的 worklet 插件（取代旧的 react-native-reanimated/plugin），必须放最后
      'react-native-worklets/plugin',
    ],
  };
};
