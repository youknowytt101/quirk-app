/**
 * 跟账号走的界面偏好（2026-12-22 从 state/homeFeedLayout.ts 抽出来，首页布局和主页帖子样式共用；以后同类偏好也用它）。
 * - 服务端是真相，本机存储只当缓存：首帧直接用本地值，不等网络
 * - set：先改本地再写服务端，失败回滚（期间又改过就不回滚，以最后一次为准）；游客只改本机，登录后同步时推上去
 * - reconcile：拿到服务端那份后调。服务端有就覆盖本地，没有（null）就把本机这份推上去；
 *   version 是发请求前取的 version()，请求在飞时本机改过的话以本机为准
 */
import { useSyncExternalStore } from 'react';

import { getStorage } from '@quirk/core/storage';
import { useSessionStore } from '@quirk/data/state/session';

const isSignedIn = () => useSessionStore.getState().status === 'signedIn';

type Options<T extends string> = {
  /** 本机存储的实例名和键 */
  storageId: string;
  key: string;
  values: readonly T[];
  fallback: T;
  save: (value: T) => Promise<void>;
};

export function createAccountPreference<T extends string>({ storageId, key, values, fallback, save }: Options<T>) {
  const storage = getStorage(storageId);
  const stored = storage.getString(key);
  let current: T = values.find((v) => v === stored) ?? fallback;
  let localVersion = 0;
  const listeners = new Set<() => void>();

  const apply = (next: T) => {
    if (next === current) return;
    current = next;
    storage.set(key, next);
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };

  return {
    version: () => localVersion,
    set(next: T) {
      const prev = current;
      localVersion += 1;
      apply(next);
      if (!isSignedIn()) return;
      save(next).catch(() => {
        if (current === next) apply(prev);
      });
    },
    async reconcile(remote: T | null, version: number) {
      if (version !== localVersion) return;
      if (remote != null) apply(remote);
      else if (isSignedIn()) await save(current);
    },
    use: (): T => useSyncExternalStore(subscribe, () => current),
  };
}
