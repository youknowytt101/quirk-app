/**
 * 参考版用 React 19.2 的 `useEffectEvent`（实验 API）。
 * 这里用 ref 实现等价语义：回调身份稳定，调用时取最新闭包。
 */
import { useCallback, useInsertionEffect, useRef } from 'react';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useEffectEvent<T extends (...args: any[]) => any>(fn: T): T {
  const ref = useRef<T>(fn);
  useInsertionEffect(() => {
    ref.current = fn;
  }, [fn]);
  return useCallback(((...args: Parameters<T>) => ref.current(...args)) as T, []);
}
