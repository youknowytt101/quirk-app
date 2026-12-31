/**
 * 【本版新增，2026-11-21】Pro 状态。
 *
 * - refreshProStatus / useProStatus：当前用户是不是 Pro（第一次用到时、本地看已过期时、补交购买后拉；结果在 proStore.status）
 * - openPlans：打开套餐页（2026-12-23 替代旧付费墙，docs/PAYWALL_PLAN.md）
 * 2026-11-24 用户要求去掉保存门槛（原 ensureCanSave / handleProRequired：Pro 用户上传的元素要 Pro 才能收藏），收费系统待重做。
 */
import { requireSignIn } from '../../../navigation/requireSignIn';
import { useEffect } from 'react';

import { repositories } from '@quirk/data';
import type { ProStatus } from '@quirk/data/models/pro';
import { navigationRef } from '../../../navigation/deepLinking';
import { useProStore } from '@quirk/data/state/proStore';
import { useSessionStore } from '@quirk/data/state/session';

/** 在路上的查询：属于哪一代账号（store reset 后不能再复用）、第几次发的（只有最后一次能写 store） */
let inFlight: { gen: number; seq: number; promise: Promise<ProStatus | null> } | null = null;
let seq = 0;

/**
 * 重新拉 Pro 状态（同一账号同时只发一个请求；force：补交购买后，不复用开通前发出的请求）。
 * 失败时返回旧值，没有旧值返回 null（不知道）
 */
export function refreshProStatus(opts: { force?: boolean } = {}): Promise<ProStatus | null> {
  const gen = useProStore.getState().generation;
  if (inFlight && inFlight.gen === gen && !opts.force) return inFlight.promise;
  const mySeq = ++seq;
  const promise = repositories.premium
    .getStatus()
    .then((status) => {
      if (gen === useProStore.getState().generation && mySeq === seq) useProStore.getState().setStatus(status);
      return gen === useProStore.getState().generation ? status : null;
    })
    .catch(() => (gen === useProStore.getState().generation ? useProStore.getState().status : null))
    .finally(() => {
      if (inFlight?.seq === mySeq) inFlight = null;
    });
  inFlight = { gen, seq: mySeq, promise };
  return promise;
}

/** 本地按到期时间算是不是 Pro（store 里的 isPro 是取到那一刻的，会话里可能已经过期） */
export const isProNow = (status: ProStatus | null | undefined, now = Date.now()) =>
  status?.isPro === true && (status.expiresAt == null || !(Date.parse(status.expiresAt) <= now));

/** 当前用户的 Pro 状态；没取到时为 null，并在登录状态下发起一次查询 */
export function useProStatus(): ProStatus | null {
  const status = useProStore((s) => s.status);
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const expired = status != null && status.isPro && !isProNow(status);
  useEffect(() => {
    // 没取到，或者本地看已经过期（后台撤销 / 续期要重新问服务端）
    if (signedIn && (status == null || expired)) void refreshProStatus();
  }, [signedIn, status, expired]);
  return status;
}

/** 打开套餐页（全局，任何地方都能调）；套餐跟账号走，游客先登录、登录后接着打开。openPacks 直接停在加量包 */
export const openPlans = () => goPlans();
export const openPacks = () => goPlans({ tab: 'PACK' });

function goPlans(params?: { tab: 'PACK' }) {
  requireSignIn(() => {
    if (navigationRef.isReady()) navigationRef.navigate('Main', { screen: 'Plans', params });
  });
}
