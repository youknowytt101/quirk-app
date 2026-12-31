/**
 * Metro 配置：Expo 默认配置 + web 构建的第三方模块替身。
 *
 * 没有 web 实现的第三方原生库，在 web 构建里换成 src/platform/web/ 下接口相同的替身；安卓构建不受影响。
 * 本仓库自己的模块按平台分叉用同名 .web.ts(x) 文件（Metro 同扩展名下先找 .web），不走这里。
 */
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Skia 的 web 实现要 CanvasKit 的 canvaskit.wasm：当静态资源打包，由 src/platform/web/skiaLoader.ts 取地址按需加载（2026-12-12 前在 startApp.web.tsx）
config.resolver.assetExts = [...config.resolver.assetExts, 'wasm', 'woff2'];

const WEB_REPLACEMENTS = {
  'react-native-keyboard-controller': path.resolve(__dirname, 'src/platform/web/keyboardController.tsx'),
  'expo-haptics': path.resolve(__dirname, 'src/platform/web/haptics.ts'),
  // 不是缺 web 实现：Image 要包 withUnistyles 才认 unistyles 样式（见替身文件头注释）；替身自己引 expo-image 时不替换（见下）
  'expo-image': path.resolve(__dirname, 'src/platform/web/expoImage.tsx'),
  // native-stack 在 web 上没有转场动画，换成 JS 版 stack（见替身文件头注释）
  '@react-navigation/native-stack': path.resolve(__dirname, 'src/platform/web/nativeStack.tsx'),
};

/**
 * 库内部模块的替身（react-native-web、react-native-screens）：按解析出的文件路径换
 * （库内部用相对路径互相引用，按模块名拦不住）。替身自己引被替换的那个文件时不替换；
 * metro 按「所在目录 + 模块名」缓存解析结果，替身引原文件要用同目录别的文件不会用到的模块名（见 scrollView.tsx）。
 * Dimensions：窗口宽度限到居中栏宽，见 src/platform/web/dimensions.ts
 */
const RNW_INTERNAL_REPLACEMENTS = [
  [/react-native-web[\\/]dist[\\/](?:cjs[\\/])?exports[\\/]Dimensions[\\/]index\.js$/, path.resolve(__dirname, 'src/platform/web/dimensions.ts')],
  // BackHandler：浏览器返回当安卓返回键，见 src/platform/web/backHandler.ts
  [/react-native-web[\\/]dist[\\/](?:cjs[\\/])?exports[\\/]BackHandler[\\/]index\.js$/, path.resolve(__dirname, 'src/platform/web/backHandler.ts')],
  // Share：取消分享不算失败、没有 Web Share 时复制到剪贴板，见 src/platform/web/share.ts
  [/react-native-web[\\/]dist[\\/](?:cjs[\\/])?exports[\\/]Share[\\/]index\.js$/, path.resolve(__dirname, 'src/platform/web/share.ts')],
  // Linking：sms: / weixin:// 等交给系统 App 的地址当前页跳转，不开空白新窗口，见 src/platform/web/linking.ts（替身包着 RNW 自带的）
  [/react-native-web[\\/]dist[\\/](?:cjs[\\/])?exports[\\/]Linking[\\/]index\.js$/, path.resolve(__dirname, 'src/platform/web/linking.ts')],
  // ScrollView：补上拖动 / 惯性事件（RNW 只发 onScroll），见 src/platform/web/scrollView.tsx；替身自己引 RNW 自带的那个时不替换（见下）
  [/react-native-web[\\/]dist[\\/](?:cjs[\\/])?exports[\\/]ScrollView[\\/]index\.js$/, path.resolve(__dirname, 'src/platform/web/scrollView.tsx')],
  // 栈里压在下面的页面保持布局、只是看不见，不用 display: none（布局变 0 会让首页分页器卸载各页），见 src/platform/web/screen.tsx
  [
    /react-native-screens[\\/](?:src|lib[\\/](?:module|commonjs))[\\/]components[\\/]Screen\.web\.(?:tsx|js)$/,
    path.resolve(__dirname, 'src/platform/web/screen.tsx'),
  ],
];

/**
 * 手势库按 `react-native-reanimated/src/…` 引一个内部文件；网页版其余地方走的是 lib/module，一引 src 就把动画库整个多打一份
 * （183 个模块、约 500 KB，运行时还是两套互不相认的实例）。网页版统一到 lib/module
 */
const REANIMATED_SRC = 'react-native-reanimated/src/';

/** Sentry 的录屏回放没用，但总入口会把它一起引进来（三百 KB），网页版换成空模块 */
const UNUSED_ON_WEB = new Set(['@sentry/replay', '@sentry/replay-canvas']);

const upstreamResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, requested, platform) => {
  const moduleName =
    platform === 'web' && requested.startsWith(REANIMATED_SRC) ? `react-native-reanimated/lib/module/${requested.slice(REANIMATED_SRC.length)}` : requested;
  if (platform === 'web' && UNUSED_ON_WEB.has(moduleName)) return { type: 'empty' };
  // 替身文件自己引原模块（包装型替身，如 expo-image）时照常解析，不然会引到自己
  if (platform === 'web' && Object.prototype.hasOwnProperty.call(WEB_REPLACEMENTS, moduleName) && context.originModulePath !== WEB_REPLACEMENTS[moduleName]) {
    return { type: 'sourceFile', filePath: WEB_REPLACEMENTS[moduleName] };
  }
  const resolved = upstreamResolve ? upstreamResolve(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
  if (platform === 'web' && resolved.type === 'sourceFile') {
    for (const [pattern, replacement] of RNW_INTERNAL_REPLACEMENTS) {
      if (pattern.test(resolved.filePath) && context.originModulePath !== replacement) return { type: 'sourceFile', filePath: replacement };
    }
  }
  return resolved;
};

module.exports = config;
