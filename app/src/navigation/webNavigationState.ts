/**
 * 网页版：页面和地址栏对应、刷新后回到原来的页面（见 webNavigationState.web.ts）。App 端不用，两个导出都是空的。
 */
import type { InitialState, NavigationState } from '@react-navigation/native';

export function readInitialNavigationState(): InitialState | undefined {
  return undefined;
}

export const onNavigationStateChange: ((state: NavigationState | undefined) => void) | undefined = undefined;
