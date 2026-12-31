/**
 * web 端注册根组件：等 App 字体和文案下载好，再取 App（loadApp，这时才求值 App 的整棵依赖）、注册。
 *
 * Skia 的 CanvasKit 不在这里加载（2026-12-12 起按需加载，见 platform/web/skiaLoader.ts）：以前在第一次渲染之前加载，
 * 7 MB 的 wasm 和它只增不减的堆对只逛首页的人也一直占着内存（iPhone 网页版用久了内存超限被系统重新载入）。
 * App 的静态依赖里因此不能有模块引 @shopify/react-native-skia，用到 Skia 的页面 / 面板都经 ensureCanvasKit() 后再 import()。
 */
import { messagesReady } from '@quirk/i18n';
import { registerRootComponent } from 'expo';
import type { ComponentType } from 'react';

import { installContinuousCorners } from './web/continuousCorners';
import { loadWebFonts } from './web/fonts';
import { installTapFocusGuard } from './web/tapFocusGuard';

export function startApp(loadApp: () => ComponentType) {
  // 连续曲率圆角（安卓在原生层做，网页版靠 corner-shape 拟合，见 platform/web/continuousCorners.ts）
  installContinuousCorners();
  // 触屏上点按钮聚焦 / 收起输入框，不被补发的 mousedown 搅乱
  installTapFocusGuard();
  // App 字体（platform/web/fonts.ts）和正在用的语言（packages/i18n/locales.web.ts）同时下，都到了再渲染：免得首屏先用后备字体、先显示文案的键
  const fonts = loadWebFonts().catch((error: unknown) => console.error('App 字体加载失败，用后备字体', error));
  const messages = messagesReady.catch((error: unknown) => console.error('文案加载失败', error));
  void Promise.all([fonts, messages]).then(() => registerRootComponent(loadApp()));
}
