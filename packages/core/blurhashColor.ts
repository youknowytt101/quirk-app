/**
 * blurHash → 主色（m2451 decode83 / getHexColorFromBlurHash；m2450 getElementBlurhashPlaceholderColorStyle）。
 *
 * - blurHash 第 2–6 位（slice(2, 6)）是 DC 分量（sRGB 打包整数），base83 解码后拆成 #rrggbb
 * - 空、长度不足 6、含非 base83 字符：'#000000'
 * - 结果按 blurHash 缓存在 Map 里（参考版两层缓存：颜色串一份、`{ backgroundColor }` 样式对象一份）
 */
export const BASE83_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';

const FALLBACK_COLOR = '#000000';
const DIGITS = new Map(Array.from(BASE83_ALPHABET, (char, index) => [char, index] as const));
const colorCache = new Map<string, string>();
const styleCache = new Map<string, { backgroundColor: string }>();

/** 原 decode83：遇到非 base83 字符返回 null */
export function decode83(value: string): number | null {
  let result = 0;
  for (const char of value) {
    const digit = DIGITS.get(char);
    if (digit == null) return null;
    result = result * 83 + digit;
  }
  return result;
}

const toHexByte = (value: number) => value.toString(16).padStart(2, '0');

/** 原 getHexColorFromBlurHash */
export function getHexColorFromBlurHash(blurHash: string | null | undefined): string {
  if (blurHash == null || blurHash.length < 6) return FALLBACK_COLOR;
  const cached = colorCache.get(blurHash);
  if (cached != null) return cached;
  const dc = decode83(blurHash.slice(2, 6));
  if (dc == null) return FALLBACK_COLOR;
  const color = `#${toHexByte((dc >> 16) & 255)}${toHexByte((dc >> 8) & 255)}${toHexByte(dc & 255)}`;
  colorCache.set(blurHash, color);
  return color;
}

/** m2450 getElementBlurhashPlaceholderColorStyle：没有 blurHash 返回 undefined */
export function getBlurhashColorStyle(blurHash: string | null | undefined): { backgroundColor: string } | undefined {
  if (blurHash == null) return undefined;
  let style = styleCache.get(blurHash);
  if (style == null) {
    style = { backgroundColor: getHexColorFromBlurHash(blurHash) };
    styleCache.set(blurHash, style);
  }
  return style;
}

/**
 * m2451 isLightHexColor：去掉 '#' 后按两位一组解析 r / g / b（÷255），
 * 亮度 0.299r + 0.587g + 0.114b > 0.7 算浅色；格式不对或解析出 NaN 返回 false。
 * 用处：分享卡（m3140）按背景色切换药丸底色。
 */
export function isLightHexColor(hexColor: string | null | undefined): boolean {
  if (hexColor == null) return false;
  const hex = hexColor.startsWith('#') ? hexColor.slice(1) : hexColor;
  if (hex.length !== 6) return false;
  const r = Number.parseInt(hex.slice(0, 2), 16) / 255;
  const g = Number.parseInt(hex.slice(2, 4), 16) / 255;
  const b = Number.parseInt(hex.slice(4, 6), 16) / 255;
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.7;
}
