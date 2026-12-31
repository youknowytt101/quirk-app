/**
 * For You 就绪检查（m3458 useEnsureForYouFeedReady）。
 *
 * - 状态 idle → checking →（repairing）→ ready / error；isActive 为真才开始检查
 * - 模块级缓存按 userId 记 hasReadyOnce（m3458 模块初值 {hasReadyOnce false, readyToken 0, result null, status 'idle'}），
 *   本会话就绪过一次后再挂载直接 ready，不再出守卫态
 * - retry：error 后重新检查（m3455 把它传给 m3463 的 onRetry）
 *
 * 本版没做的：参考版 useRunOnReconnect（断网恢复后自动重试）、readyToken 递增驱动的刷新。
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { ensureForYouFeedReady } from '@quirk/data/queries/forYouPage';
import { useViewerId } from '@quirk/data/state/session';

export type ForYouGuardStatus = 'idle' | 'checking' | 'repairing' | 'ready' | 'error';

type Entry = { hasReadyOnce: boolean; status: ForYouGuardStatus };
const cache = new Map<string, Entry>();
const initial = (): Entry => ({ hasReadyOnce: false, status: 'idle' });

export function useEnsureForYouFeedReady({ isActive }: { isActive: boolean }) {
  const userId = useViewerId() ?? '';
  const [entry, setEntry] = useState<Entry>(() => cache.get(userId) ?? initial());
  const runId = useRef(0);

  const update = useCallback(
    (next: Entry) => {
      cache.set(userId, next);
      setEntry(next);
    },
    [userId],
  );

  const run = useCallback(() => {
    const id = ++runId.current;
    update({ hasReadyOnce: false, status: 'checking' });
    ensureForYouFeedReady(() => {
      if (runId.current === id) update({ hasReadyOnce: false, status: 'repairing' });
    }).then(
      (result) => {
        if (runId.current !== id) return;
        update(result.status === 'ready' ? { hasReadyOnce: true, status: 'ready' } : { hasReadyOnce: false, status: 'error' });
      },
      () => {
        if (runId.current === id) update({ hasReadyOnce: false, status: 'error' });
      },
    );
  }, [update]);

  useEffect(() => {
    if (!isActive) return;
    const current = cache.get(userId) ?? initial();
    if (current.hasReadyOnce || current.status === 'checking' || current.status === 'repairing') return;
    if (current.status === 'error') return; // 出错后等用户点重试
    run();
  }, [isActive, run, userId]);

  return { status: entry.status, hasReadyOnce: entry.hasReadyOnce, retry: run };
}
