/** 1200 -> "1.2k"，1_500_000 -> "1.5m"；与参考版合集卡片的计数写法一致（"1.2k Elements"） */
export function formatCompactCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${trim(n / 1000)}k`;
  return `${trim(n / 1_000_000)}m`;
}

function trim(v: number) {
  return v.toFixed(1).replace(/\.0$/, '');
}
