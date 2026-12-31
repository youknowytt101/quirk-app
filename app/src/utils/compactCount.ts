/**
 * 图标旁的数字：按界面语言短写（1.2K / 1.2万），往下取整不夸大。
 * 2026-12-19 从 features/element/comments/commentFormat.ts 挪到这里（探索页卡片的浏览量 features/shared/CoverCard 也用）。
 */
export function formatCompactCount(n: number, lang: string) {
  const one = (x: number) => {
    const v = Math.floor(x * 10) / 10;
    return v >= 10 ? String(Math.floor(v)) : String(v);
  };
  const tenThousand = /^(zh|ja)/.test(lang) ? '万' : /^ko/.test(lang) ? '만' : null;
  if (tenThousand != null) {
    if (n >= 100_000_000) return `${one(n / 100_000_000)}${/^ko/.test(lang) ? '억' : /^ja/.test(lang) ? '億' : '亿'}`;
    if (n >= 10_000) return `${one(n / 10_000)}${tenThousand}`;
    return String(n);
  }
  if (n >= 1_000_000) return `${one(n / 1_000_000)}M`;
  if (n >= 1_000) return `${one(n / 1_000)}K`;
  return String(n);
}
