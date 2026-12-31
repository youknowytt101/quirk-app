/**
 * 当前打开的底部面板数（m2162 useSheetStore）。
 * 参考版是 zustand create，初值 { openSheetCount: 0 }：
 * - sheetDidPresent：openSheetCount + 1
 * - sheetDidDismiss：Math.max(0, openSheetCount − 1)
 * 由 AppSheet（m2160 SheetContent）和叠在面板上面的 OverlaySheet 维护；
 * 元素页视频（m2392 VideoPlayerSurface）在 openSheetCount > 0 时暂停。
 *
 * 本版 2026-12-13：closeAllRequest 每加一，开着的 AppSheet / OverlaySheet 都按用户关闭处理（调 onClose）。登录弹层（navigation/requireSignIn.ts）
 * 弹出前用：底部面板是原生窗口（TrueSheet），会盖在登录页上面。
 */
import { createStore } from '@quirk/core/createStore';

type SheetState = {
  openSheetCount: number;
  sheetDidPresent: () => void;
  sheetDidDismiss: () => void;
  closeAllRequest: number;
  requestCloseAll: () => void;
};

export const useSheetStore = createStore<SheetState>((api) => ({
  openSheetCount: 0,
  sheetDidPresent: () => api.setState((s) => ({ openSheetCount: s.openSheetCount + 1 })),
  sheetDidDismiss: () => api.setState((s) => ({ openSheetCount: Math.max(0, s.openSheetCount - 1) })),
  closeAllRequest: 0,
  requestCloseAll: () => api.setState((s) => ({ closeAllRequest: s.closeAllRequest + 1 })),
}));

/** 关掉所有开着的面板，都关完（或等满 maxWaitMs）后执行 fn；没有开着的直接执行 */
export function afterAllSheetsClosed(fn: () => void, maxWaitMs: number) {
  if (useSheetStore.getState().openSheetCount === 0) {
    fn();
    return;
  }
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    unsubscribe();
    clearTimeout(timer);
    fn();
  };
  const unsubscribe = useSheetStore.subscribe(() => {
    if (useSheetStore.getState().openSheetCount === 0) finish();
  });
  const timer = setTimeout(finish, maxWaitMs);
  useSheetStore.getState().requestCloseAll();
}
