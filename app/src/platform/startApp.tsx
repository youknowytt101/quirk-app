/**
 * 注册根组件（index.ts 调用，传入取 App 的函数）。原生端直接取、直接注册；web 端见 startApp.web.tsx（先加载 Skia 的 CanvasKit 再取 App）。
 */
import { registerRootComponent } from 'expo';
import type { ComponentType } from 'react';

export function startApp(loadApp: () => ComponentType) {
  registerRootComponent(loadApp());
}
