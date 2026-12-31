const shortUnits = { second: 's', minute: 'm', hour: 'h', day: 'd', week: 'w', year: 'y' };

/** 时间线按应用语言翻译单位，和短格式共用时间分段。 */
export function timeAgoParts(iso: string, now = Date.now()): { unit: keyof typeof shortUnits; count: number } | null {
  const seconds = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  if (!Number.isFinite(seconds)) return null;
  if (seconds < 60) return { unit: 'second', count: seconds };
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return { unit: 'minute', count: minutes };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { unit: 'hour', count: hours };
  const days = Math.floor(hours / 24);
  if (days < 7 * 8) return { unit: 'day', count: days };
  if (days < 365) return { unit: 'week', count: Math.floor(days / 7) };
  return { unit: 'year', count: Math.floor(days / 365) };
}

/** 短格式相对时间：45s / 5m / 3h / 9d / 2w / 1y（Following 动态头部 "· 9d"）。 */
export function formatTimeAgoShort(iso: string, now = Date.now()): string {
  const parts = timeAgoParts(iso, now);
  return parts ? `${parts.count}${shortUnits[parts.unit]}` : '';
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();

/**
 * 时间线发布时间（2026-12-21，同 X）：满 7 天起显示日期（「10月31日」），不是今年的带年份；
 * 不满 7 天返回 null，由调用方画相对时间。
 */
export function timelineDate(iso: string, language: string, now = Date.now()): string | null {
  const date = new Date(iso);
  const age = now - date.getTime();
  if (!Number.isFinite(age) || age < 7 * 24 * 60 * 60 * 1000) return null;
  const withYear = date.getFullYear() !== new Date(now).getFullYear();
  const key = `${language}:${withYear}`;
  let format = dateFormats.get(key);
  if (format == null) {
    format = new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' as const } : null) });
    dateFormats.set(key, format);
  }
  return format.format(date);
}
