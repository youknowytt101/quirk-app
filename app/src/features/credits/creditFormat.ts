/** 积分页面共用的数字和日期写法 */
import { CREDITS_PER_YUAN, type CreditAccount, type PlanTier } from '@quirk/data/models/credits';

/** 1,286.4：带千分位，最多一位小数（服务端就是按 0.1 积分记的） */
export function formatCredits(value: number, lang: string): string {
  try {
    return new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(value);
  } catch {
    return String(Math.round(value * 10) / 10);
  }
}

/** 这些积分值多少钱：¥29.63（按买入价，一律人民币） */
export function formatCreditsValue(credits: number, lang: string): string {
  const yuan = credits / CREDITS_PER_YUAN;
  try {
    return new Intl.NumberFormat(lang, { style: 'currency', currency: 'CNY' }).format(yuan);
  } catch {
    return `¥${yuan.toFixed(2)}`;
  }
}

/** 明细里的增减：+100 / -5.9 */
export const formatDelta = (delta: number, lang: string) => `${delta > 0 ? '+' : ''}${formatCredits(delta, lang)}`;

/** 1月12日 */
export function formatDay(date: Date, lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric' }).format(date);
  } catch {
    return `${date.getMonth() + 1}/${date.getDate()}`;
  }
}

/** 到期日：不在今年的带上年份（加量包一年后到期，不带年会看成今天） */
export function formatExpiry(date: Date, lang: string): string {
  if (date.getFullYear() === new Date().getFullYear()) return formatDay(date, lang);
  try {
    return new Intl.DateTimeFormat(lang, { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
  } catch {
    return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
  }
}

/** 1月12日 14:20 */
export function formatMoment(date: Date, lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
  } catch {
    return formatDay(date, lang);
  }
}

/** 档位名是品牌名，不翻译；免费版走文案 credits.free */
export const PAID_TIER_NAMES: Record<Exclude<PlanTier, 'FREE'>, string> = { PRO: 'Pro', MAX: 'Max' };

/** 某一档每月一共多少 */
export function monthlyCredits(account: CreditAccount | null, tier: PlanTier): number {
  return account?.plans.find((p) => p.tier === tier)?.base ?? 0;
}
