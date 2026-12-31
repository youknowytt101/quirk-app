/**
 * 【本版新增，参考版没有】Pro 会员（2026-11-21 用户定，替代原「付费合集 / 付费看图 / UCOIN」）。
 *
 * 2026-11-24 用户要求去掉「Pro 用户上传的元素要开通 Pro 才能收藏」整套门槛（元素 Pro 标、保存前拦截、PRO_REQUIRED），
 * 收费系统待重做；现在只剩会员状态本身（付费墙模拟开通、设置页到期日、用户名后的 PRO 徽章）。
 */

import type { PlanTier } from './credits';

/** 当前用户的 Pro 状态 */
export type ProStatus = {
  isPro: boolean;
  /** 到期时间（ISO）；没开过为 null */
  expiresAt: string | null;
  /** 哪一档（2026-12-23） */
  tier: PlanTier;
};

export const NOT_PRO: ProStatus = { isPro: false, expiresAt: null, tier: 'FREE' };
