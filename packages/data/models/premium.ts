/**
 * 付费套餐（m2971 usePremiumSubscription，底层是 RevenueCat）。
 * 2026-12-23 用户定（docs/PAYWALL_PLAN.md 第 3 节）：Pro / Max 两档，各有连续包月、连续包年，人民币标价；每月积分在服务端（credits.plans）。
 * 之前的 weekly 和美元价都不用了。
 */
import type { PlanTier } from './credits';

export type PaidTier = Exclude<PlanTier, 'FREE'>;
export type PremiumPlanKey = 'monthly' | 'annual';

export type PremiumPlan = {
  tier: PaidTier;
  key: PremiumPlanKey;
  /** 一期的价格 */
  amount: string;
};

/**
 * 只用于展示：购买 2026-12-24 清掉了，等新方案。
 * 2026-12-23 用户定：全部价格按同一个汇率 ¥1 = 100 积分，买多买少一个价；包年是包月的 12 倍，不打折。改积分数就要跟着改价格。
 */
export const PREMIUM_PLANS: PremiumPlan[] = [
  { tier: 'PRO', key: 'monthly', amount: '¥30' },
  { tier: 'PRO', key: 'annual', amount: '¥360' },
  { tier: 'MAX', key: 'monthly', amount: '¥90' },
  { tier: 'MAX', key: 'annual', amount: '¥1,080' },
];

/** 加量包（2026-12-23，一次性购买，六档）：给多少积分在服务端（credits.packOffers），这里是价格，用法同 PREMIUM_PLANS */
export const PACK_PRICES: Record<string, string> = {
  quirk_credits_1000: '¥10',
  quirk_credits_3000: '¥30',
  quirk_credits_5000: '¥50',
  quirk_credits_10000: '¥100',
  quirk_credits_20000: '¥200',
  quirk_credits_50000: '¥500',
};
