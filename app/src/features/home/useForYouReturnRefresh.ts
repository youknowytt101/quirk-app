/**
 * For You 回访自动刷新（m3460 useForYouReturnRefresh，S6 / F7）。
 *
 * 参数（m3455 ForYouFeed 传入）：
 * - isActive：Home 页聚焦且 pager 停在 For You（m3433：isFocused && activeKey === 'for-you'）
 * - isActivePage：pager 停在 For You（不管 Home 是否聚焦）
 * - isFirstPageMissing()：第一页缺失（读 firstPageMissingRef）
 * - onReload：重挂 feed（m3455：chrome.revealHeader + reloadToken + 1）
 *
 * 逻辑逐条照 m3460：
 * - markLeft（t1）：离开时刻为空才记 Date.now()
 * - handleReturn（t2）：取出离开时刻并清空；第一页缺失直接 onReload；否则离开时刻存在、开关开、
 *   Date.now() − 离开时刻 ≥ seconds × 1000 时 onReload
 * - isActive 变化（t3，useEffectEvent）：不在 For You 页（!isActivePage）什么都不做；变成活跃时标记「曾活跃」并 handleReturn；
 *   变成不活跃且曾活跃、当前底部标签不是 Home 时 markLeft（Home 内切到 Following 不算离开）
 * - isActivePage 变真（t4）：清空离开时刻
 * - 活跃时监听 AppState（t6 / t9）：'background' → markLeft；'active' → handleReturn；其余状态（inactive）不动
 */
import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { repositories } from '@quirk/data';
import { getForYouReturnRefreshSeconds, isForYouReturnRefreshEnabled } from '@quirk/data/repositories/FeatureFlagRepository';
import { getActiveTabNameFromState } from '../../navigation/activeTab';
import { navigationRef } from '../../navigation/deepLinking';
import { Routes } from '../../navigation/routes';

type Input = {
  isActive: boolean;
  isActivePage: boolean;
  isFirstPageMissing: () => boolean;
  onReload: () => void;
};

export function useForYouReturnRefresh({ isActive, isActivePage, isFirstPageMissing, onReload }: Input) {
  const enabled = isForYouReturnRefreshEnabled(repositories.flags);
  const seconds = getForYouReturnRefreshSeconds(repositories.flags);
  const leftAtRef = useRef<number | null>(null);
  const hasBeenActiveRef = useRef(false);

  // useEffectEvent 的替代：每次渲染更新最新回调，effect 里经 ref 调
  const latest = useRef({ isActivePage, isFirstPageMissing, onReload, enabled, seconds });
  latest.current = { isActivePage, isFirstPageMissing, onReload, enabled, seconds };

  const markLeft = useRef(() => {
    if (leftAtRef.current == null) leftAtRef.current = Date.now();
  }).current;

  const handleReturn = useRef(() => {
    const leftAt = leftAtRef.current;
    leftAtRef.current = null;
    const current = latest.current;
    if (current.isFirstPageMissing()) {
      current.onReload();
      return;
    }
    if (leftAt != null && current.enabled && Date.now() - leftAt >= current.seconds * 1000) current.onReload();
  }).current;

  // t4：回到 For You 页时清空离开时刻
  useEffect(() => {
    if (isActivePage) leftAtRef.current = null;
  }, [isActivePage]);

  // t3 / t7：isActive 变化
  useEffect(() => {
    if (!latest.current.isActivePage) return;
    if (isActive) {
      hasBeenActiveRef.current = true;
      handleReturn();
      return;
    }
    if (!hasBeenActiveRef.current) return;
    const tab = navigationRef.isReady() ? getActiveTabNameFromState(navigationRef.getRootState()) : undefined;
    if (tab !== Routes.HOME) markLeft();
  }, [isActive, handleReturn, markLeft]);

  // t6 / t9：活跃时听前后台
  useEffect(() => {
    if (!isActive) return;
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'background') markLeft();
      else if (state === 'active') handleReturn();
    });
    return () => sub.remove();
  }, [isActive, handleReturn, markLeft]);
}
