/** AI 积分（本版新增，2026-12-23，docs/PAYWALL_PLAN.md；服务端 server/src/graphql/creditSchema.ts） */

export type PlanTier = 'FREE' | 'PRO' | 'MAX';

/** 买入价：¥1 = 100 积分（套餐和加量包同价，models/premium.ts；服务端 server/src/modules/credits/rules.ts CREDITS_PER_YUAN） */
export const CREDITS_PER_YUAN = 100;

type CreditBucket = { remaining: number };
/** 一个加量包、后台手动发的一笔，或别人转来的一笔（GIFT） */
export type CreditLot = { id: string; source: 'ADMIN' | 'PACK' | 'GIFT'; remaining: number; total: number; expiresAt: string };

export type CreditAccount = {
  tier: PlanTier;
  balance: number;
  /** 本期一共有的（balance + 本期已用），进度条按它算满格 */
  total: number;
  /** 套餐积分 */
  base: CreditBucket;
  /** 单独买的加量包 */
  pack: CreditBucket;
  /** 还没用完的，先到期的在前 */
  packs: CreditLot[];
  /** 套餐积分下次重置的时间 */
  periodEnd: string;
  /** 各档每月给多少 */
  plans: { tier: PlanTier; base: number }[];
  /** 能买的加量包，从少到多；productId 是 Google Play 商品 id */
  packOffers: { productId: string; credits: number }[];
};

/** 全部用途，和服务端 server/src/modules/credits/rules.ts 的 CREDIT_KINDS 对应（大写） */
export type CreditEntryKind =
  'CHAT' | 'ANALYSIS' | 'IMAGE' | 'TIP_OUT' | 'TIP_IN' | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'PLAN' | 'ADMIN' | 'PACK' | 'RETURN' | 'REFUND' | 'DEDUCT' | 'EXPIRE';

export type CreditEntry = {
  id: string;
  kind: CreditEntryKind;
  /** 对话标题；打赏 / 转账是对方的名字；没有时按 kind 显示 */
  title: string | null;
  /** 点开去哪：AI 对话 / 对方主页 / 解析的帖子；都没有就不能点 */
  conversationId: string | null;
  userId: string | null;
  elementId: string | null;
  /** 正数发放、负数扣减 */
  delta: number;
  createdAt: string;
};
