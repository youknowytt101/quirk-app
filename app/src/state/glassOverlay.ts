/**
 * 屏幕上有没有画在页面里的毛玻璃弹层（components/GlassSheet）。它不是原生面板，在侧边栏的右滑手势范围里，
 * 开着时侧边栏手势要停（features/home/HomeDrawerLayout），不然横滑会把弹层连页面一起推开。
 */
import { useEffect } from 'react';

import { createStore } from '@quirk/core/createStore';

const useGlassOverlayStore = createStore<{ count: number }>(() => ({ count: 0 }));

export const useHasGlassOverlay = () => useGlassOverlayStore((s) => s.count > 0);

/** 弹层挂着时登记自己 */
export function useRegisterGlassOverlay(active: boolean) {
  useEffect(() => {
    if (!active) return;
    useGlassOverlayStore.setState((s) => ({ count: s.count + 1 }));
    return () => useGlassOverlayStore.setState((s) => ({ count: s.count - 1 }));
  }, [active]);
}
