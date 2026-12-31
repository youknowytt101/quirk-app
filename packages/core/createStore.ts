/**
 * 极简选择器 store，接口对齐参考版用的 zustand（参考版里是 zustand + MMKV 持久化）。
 * 只提供 getState / setState / subscribe 和带选择器的 hook。
 */
import { useSyncExternalStore } from 'react';

export type StoreApi<T> = {
  getState: () => T;
  setState: (partial: Partial<T> | ((state: T) => Partial<T>)) => void;
  subscribe: (listener: () => void) => () => void;
};

export type UseStore<T> = (<S>(selector: (state: T) => S) => S) & StoreApi<T>;

export function createStore<T extends object>(create: (api: StoreApi<T>) => T): UseStore<T> {
  let state: T;
  const listeners = new Set<() => void>();

  const api: StoreApi<T> = {
    getState: () => state,
    setState(partial) {
      const patch = typeof partial === 'function' ? partial(state) : partial;
      state = { ...state, ...patch };
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  state = create(api);

  const useStore = (<S>(selector: (s: T) => S) => useSyncExternalStore(api.subscribe, () => selector(state))) as UseStore<T>;

  useStore.getState = api.getState;
  useStore.setState = api.setState;
  useStore.subscribe = api.subscribe;
  return useStore;
}
