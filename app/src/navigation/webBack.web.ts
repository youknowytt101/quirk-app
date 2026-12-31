/**
 * 网页版：浏览器返回 = 安卓返回键（src/platform/web/backHandler.ts，也就是 web 构建里的 BackHandler）。
 * 安卓上 React Navigation 自己监听返回键退一页；web 上它不管，这里把「导航能退就退一页」设成默认处理。
 * 导航就绪时（App 的 NavigationContainer onReady）调用。
 */
import { setWebDefaultBackHandler } from '../platform/web/backHandler';
import { navigationRef } from './deepLinking';

export function installWebBack(): void {
  setWebDefaultBackHandler(() => {
    if (!navigationRef.isReady() || !navigationRef.canGoBack()) return false;
    navigationRef.goBack();
    return true;
  });
}
