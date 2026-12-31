/**
 * 【本版新增 2026-12-23】每个页面外面的错误边界：一个页面渲染出错只坏这一页，别的页面和底栏照常用。
 * 用法：导航器上写 `screenLayout={screenBoundary}`，这个导航器里的每个页面都包上。新加导航器也要写。
 */
import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import type { ReactElement } from 'react';

import { ErrorBoundary } from '../components/ErrorBoundary';

type LayoutArgs = { route: { name: string }; navigation: unknown; children: ReactElement };

export function screenBoundary({ route, navigation, children }: LayoutArgs) {
  const nav = navigation as NavigationProp<ParamListBase>;
  return (
    <ErrorBoundary where={`screen:${route.name}`} canGoBack={() => nav.canGoBack()} onBack={() => nav.goBack()}>
      {children}
    </ErrorBoundary>
  );
}
