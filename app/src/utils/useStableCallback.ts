import { useCallback, useLayoutEffect, useRef } from 'react';

/** 引用一直不变、调用时走最新的函数：传给 memo 过的格子用。只能在事件里调，不能在渲染里调 */
export function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn);
  useLayoutEffect(() => {
    ref.current = fn;
  });
  return useCallback((...args: A) => ref.current(...args), []);
}
