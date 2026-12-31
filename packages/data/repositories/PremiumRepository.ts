import type { ProStatus } from '../models/pro';

/**
 * 订阅（m2971 usePremiumSubscription）。本版 2026-11-21：订阅 = Pro 会员（data/models/pro）。
 * 只剩 Pro 状态；购买 2026-12-24 清掉了，等新方案。
 */
export interface PremiumRepository {
  /** 当前用户的 Pro 状态 */
  getStatus(): Promise<ProStatus>;
}
