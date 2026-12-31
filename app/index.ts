// 错误上报最先初始化，启动阶段的崩溃也能接住（发布包且配了 DSN 才启用，见 src/observability/sentry.ts）
import './src/observability/sentry';
// 网页版：上一个页面是不是被系统杀掉后重新载入的，是就报给 Sentry（src/observability/pageKillReport.web.ts；App 端空模块）
import './src/observability/pageKillReport';

// 注册根组件：原生直接 registerRootComponent，web 先加载 Skia 的 CanvasKit（src/platform/startApp.web.tsx）。
// 放在这个位置是为了让 'expo'（Expo.fx：全局 URL / fetch 等、expo-asset 的地址转换）和以前一样在 unistyles 之前求值
import { startApp } from './src/platform/startApp';

// 顺序要紧：unistyles 必须在任何用到样式表的模块之前初始化
import './src/theme/unistyles';
import '@quirk/i18n';
// 客户端身份、页面焦点、登录失效处理接给共享包，要在第一次渲染和第一个请求之前
import './src/platform/hostBindings';

// App 整棵依赖交给 startApp 到时候再求值（不在这里 import）：web 要等 CanvasKit 加载完。
// Skia 的 web 版在模块求值那一刻就按 global.CanvasKit 建好 Skia 对象（Skia.web.ts），提前 import 的话字体 / 图片工厂永远是空的，
// 分享卡片、画布截图都报 Cannot read properties of undefined（2026-12-12 查明，见 src/platform/startApp.web.tsx）
// eslint-disable-next-line @typescript-eslint/no-require-imports
startApp(() => (require('./src/App') as typeof import('./src/App')).default);
