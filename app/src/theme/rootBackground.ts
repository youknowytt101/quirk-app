/**
 * 根视图底色跟应用当前主题走（本版 2026-12-11）。
 *
 * 元素页用 fade 转场（navigation/MainNavigator.tsx）：返回时上一页 1→0、首页 0→1 同时 150ms，中间两页都半透明，
 * 透出来的是最底下的根视图。之前根视图没设底色，安卓主题 DayNight 按**系统**外观给窗口色：设置里强制深色、
 * 系统是浅色时，深色页面中间泛一层白。和状态栏同理（theme/statusBar.ts）：跟应用主题，不跟系统。
 * 导航容器的主题底色见 theme/navigationTheme.ts。网页版见 rootBackground.web.ts。
 */
import { useEffect } from 'react';
import { UnistylesRuntime, useUnistyles } from 'react-native-unistyles';

/** 安卓 / iOS 根视图底色 = 主题背景色 */
export function useRootViewBackground() {
  const { theme } = useUnistyles();
  const color = theme.colors.surfacePage;
  useEffect(() => {
    UnistylesRuntime.setRootViewBackgroundColor(color);
  }, [color]);
}
