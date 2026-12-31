/**
 * 当前底部标签名（m1894 getActiveTabNameFromState）。
 *
 * 根 state 当前路由是主标签导航器（本版根栈里叫 'Main'，原 Routes.MAIN_TABS）就用它，否则在根 routes 里找主标签那一项；
 * 取主标签导航器子 state 的当前路由名。子 state 还没生成（从未切过标签）时按初始标签 Home。
 * 参考版找不到主标签时的返回值没细核（待确认），这里返回 undefined。
 */
import type { NavigationState, PartialState } from '@react-navigation/native';

import { Routes } from './routes';

const MAIN_TABS_ROUTE = 'Main';

type AnyState = NavigationState | PartialState<NavigationState> | undefined;

export function getActiveTabNameFromState(state: AnyState): string | undefined {
  if (state?.routes == null) return undefined;
  const active = state.routes[state.index ?? 0];
  const main = active?.name === MAIN_TABS_ROUTE ? active : state.routes.find((route) => route.name === MAIN_TABS_ROUTE);
  if (main == null) return undefined;
  const tabs = main.state as AnyState;
  if (tabs?.routes == null) return Routes.HOME;
  return tabs.routes[tabs.index ?? 0]?.name;
}
