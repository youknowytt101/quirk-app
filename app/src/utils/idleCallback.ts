/**
 * 等主线程空闲再跑（requestIdleCallback 的统一入口）。
 *
 * iOS / macOS Safari（含添加到主屏幕的网页版）没有 requestIdleCallback / cancelIdleCallback，直接调用会抛 ReferenceError；
 * 在 effect 里抛出会让整棵 React 树卸载、页面变成空白不响应（2026-12-15 网页版有带封面的合集后点主页卡死）。
 * 所以 app 里一律走这里，ESLint 禁止直接用这两个全局（eslint.config.js）。
 *
 * - 有 requestIdleCallback：原样调用（timeout 透传）
 * - 没有：setTimeout(fallbackDelayMs) 代替，缺省 1ms（下一轮事件循环）
 * - 返回取消函数，重复调用无副作用
 */
export type IdleOptions = {
  /** 传给 requestIdleCallback 的 timeout：等这么久还没空闲也照跑 */
  timeout?: number;
  /** 没有 requestIdleCallback 时用 setTimeout 等多久 */
  fallbackDelayMs?: number;
};

export function scheduleIdle(callback: () => void, options: IdleOptions = {}): () => void {
  const g = globalThis as {
    requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
    cancelIdleCallback?: (handle: number) => void;
  };
  if (typeof g.requestIdleCallback === 'function') {
    const handle = g.requestIdleCallback(callback, options.timeout != null ? { timeout: options.timeout } : undefined);
    return () => g.cancelIdleCallback?.(handle);
  }
  const timer = setTimeout(callback, options.fallbackDelayMs ?? 1);
  return () => clearTimeout(timer);
}
