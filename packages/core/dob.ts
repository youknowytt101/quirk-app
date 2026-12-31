/**
 * 生日的格式转换（m1744：padTwoDigits / parseDateParts / formatDobDisplayValue /
 * formatDob / parseDobInputDate / normalizeDob）。
 * - 界面上显示 "MM / DD / YYYY"（原 formatDobDisplayValue 用 ' / ' 拼接）
 * - 接口里存 "YYYY-MM-DD"
 * 原 parseDateParts 的三个分支没完全还原，这里按两种写法解析：ISO（可带时间）和 "MM / DD / YYYY"（斜杠两边空格可有可无）。
 */

export function padTwoDigits(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

type DateParts = { year: number; month: number; day: number };

function isValidDateParts({ year, month, day }: DateParts): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function parseDateParts(value: string): DateParts | null {
  const text = value.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(text);
  if (iso) {
    const parts = { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]) };
    return isValidDateParts(parts) ? parts : null;
  }
  const display = /^(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})$/.exec(text);
  if (display) {
    const parts = { year: Number(display[3]), month: Number(display[1]), day: Number(display[2]) };
    return isValidDateParts(parts) ? parts : null;
  }
  return null;
}

/** 今天满几岁（按本地日期）；没填、解析失败给 null */
export function ageOf(birthday: string | null | undefined, now = new Date()): number | null {
  const parts = birthday ? parseDateParts(birthday) : null;
  if (!parts) return null;
  const month = now.getMonth() + 1;
  const had = month > parts.month || (month === parts.month && now.getDate() >= parts.day);
  return now.getFullYear() - parts.year - (had ? 0 : 1);
}

/** Date → "MM / DD / YYYY" */
export function formatDobDisplayValue(date: Date): string {
  return [padTwoDigits(date.getMonth() + 1), padTwoDigits(date.getDate()), String(date.getFullYear())].join(' / ');
}

/** 接口里的生日 → 显示用字符串；空或解析失败给 '' */
export function formatDob(birthday: string | null | undefined): string {
  if (!birthday) return '';
  const parts = parseDateParts(birthday);
  if (!parts) return '';
  return formatDobDisplayValue(new Date(parts.year, parts.month - 1, parts.day));
}

/** 输入框里的字符串 → 本地时区的 Date；解析失败 null */
export function parseDobInputDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const parts = parseDateParts(value);
  return parts ? new Date(parts.year, parts.month - 1, parts.day) : null;
}

/** 显示用字符串 → "YYYY-MM-DD"（提交给接口）；解析失败 null */
export function normalizeDob(value: string | null | undefined): string | null {
  if (!value) return null;
  const parts = parseDateParts(value);
  if (!parts) return null;
  return `${parts.year}-${padTwoDigits(parts.month)}-${padTwoDigits(parts.day)}`;
}
