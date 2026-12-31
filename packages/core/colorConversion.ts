/**
 * 十六进制 / HSV 互转（m2188 normalizeHexColor / hsvToRgb / hsvToHex / hexToHsv）。
 * 色值都是 6 位十六进制，不带 alpha；h / s / v 都是 0..1。
 */

const HEX_PATTERN = /^#?[0-9a-fA-F]{6}$/;

/** m2188 normalizeHexColor：合法就补上 '#'，否则返回 null */
export function normalizeHexColor(value: string | null | undefined) {
  if (value == null) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (!HEX_PATTERN.test(trimmed)) return null;
  return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
}

/** m2188 hsvToRgb，返回 0..255 的三通道 */
export function hsvToRgb(h: number, s: number, v: number) {
  const hh = ((h % 1) + 1) % 1;
  const i = Math.floor(hh * 6);
  const f = hh * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  let r = 0;
  let g = 0;
  let b = 0;
  switch (i % 6) {
    case 0:
      r = v;
      g = t;
      b = p;
      break;
    case 1:
      r = q;
      g = v;
      b = p;
      break;
    case 2:
      r = p;
      g = v;
      b = t;
      break;
    case 3:
      r = p;
      g = q;
      b = v;
      break;
    case 4:
      r = t;
      g = p;
      b = v;
      break;
    case 5:
      r = v;
      g = p;
      b = q;
      break;
  }
  return {
    r: Math.round(Math.min(Math.max(r, 0), 1) * 255),
    g: Math.round(Math.min(Math.max(g, 0), 1) * 255),
    b: Math.round(Math.min(Math.max(b, 0), 1) * 255),
  };
}

/** m2188 hsvToHex：不带 '#' 的 6 位大写十六进制 */
export function hsvToHex(h: number, s: number, v: number) {
  const { r, g, b } = hsvToRgb(h, s, v);
  const toHex = (channel: number) => channel.toString(16).padStart(2, '0').toUpperCase();
  return `${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** m2188 hexToHsv：输入 6 位十六进制（可带 '#'），不合法返回 null */
export function hexToHsv(hex: string): { h: number; s: number; v: number } | null {
  const normalized = normalizeHexColor(hex);
  if (normalized == null) return null;
  const value = normalized.slice(1);
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  const s = max === 0 ? 0 : delta / max;
  return { h, s, v: max };
}
