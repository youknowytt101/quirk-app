/**
 * 图片 URL 尺寸参数（m1207：hasImageSizeParams / getScaledImageUrl / withImageSizeParams / withImageHeightParams /
 * getStrippedImageUrl；m1728：withGridSizeParams）。函数名、参数顺序、缺省值照参考版。
 *
 * 只对字符串 URL 起作用；空串原样返回（参考版判断 url === ''）。随包图片不是 URL，调用方不传进来（见 AppImage）。
 */
const SIZE_PARAM_PATTERN = /(?:^|[?&])(w|h)=/;

const separatorFor = (url: string) => (url.includes('?') ? '&' : '?');

/** 原 hasImageSizeParams */
export function hasImageSizeParams(url: string): boolean {
  return SIZE_PARAM_PATTERN.test(url);
}

/** 原 getScaledImageUrl：`w=<width>&format=<format>` */
export function getScaledImageUrl(url: string, width: number, format = 'webp'): string {
  if (url === '') return url;
  return `${url}${separatorFor(url)}w=${width}&format=${format}`;
}

/** 原 withImageSizeParams：`w / h / fit / format`，h 缺省等于 w，fit 缺省 cover，format 缺省 webp（传空则不带） */
export function withImageSizeParams(url: string, width: number, height: number = width, fit = 'cover', format: string | null = 'webp'): string {
  if (url === '') return url;
  const formatPart = format ? `&format=${format}` : '';
  return `${url}${separatorFor(url)}w=${width}&h=${height}&fit=${fit}${formatPart}`;
}

/** 原 withImageHeightParams：`h / fit`；url 为空（假值）原样返回 */
export function withImageHeightParams(url: string, height: number, fit = 'cover'): string {
  if (!url) return url;
  return `${url}${separatorFor(url)}h=${height}&fit=${fit}`;
}

/** 原 getStrippedImageUrl：去掉查询串 */
export function getStrippedImageUrl(url: string): string {
  return url.split('?')[0] ?? url;
}

/** m2176 resolveElementMediaSources（preferThumbnail）的最小宽度 */
export const MIN_THUMBNAIL_WIDTH = 120;
/**
 * 【本版】自有后端的缩略图档位（server/src/modules/media/storage.ts THUMB_WIDTHS，两边一致）：w 落到不小于它的最小一档，
 * 回那一档宽的 webp；超过最大档回原图。
 */
export const THUMBNAIL_WIDTHS = [400, 600, 900] as const;
/** 标准档（2026-12-12 分档之前所有网格固定要的宽度；分享卡预览等不随设备变的地方用） */
export const STANDARD_THUMBNAIL_WIDTH = 600;

/** 需要的像素宽对应的档；超过最大档用最大档 */
export function thumbnailTierFor(pixels: number): number {
  return THUMBNAIL_WIDTHS.find((tier) => pixels <= tier) ?? THUMBNAIL_WIDTHS[THUMBNAIL_WIDTHS.length - 1];
}

let gridPixelsProvider: (() => number) | null = null;
let gridTier: number | null = null;

/**
 * 宿主（app）注入「网格一列要多少像素宽」的算法（列宽 × 像素密度；共享包不碰平台库，见 app/scripts/check-packages.mjs）。
 * 没注入时按标准档。
 */
export function setGridThumbnailPixelsProvider(provider: () => number) {
  gridPixelsProvider = provider;
  gridTier = null;
}

/**
 * 【本版 2026-12-12】本机网格缩略图档：宿主给的列宽像素取不小于它的最小一档。低密度屏 400 省流量，常见手机 600，
 * 3.5 倍密度大屏和高分屏网页 900。第一次用到时算一次、整个会话固定：缓存键（`id:thumb…`）和 CDN URL 要稳定，转屏 / 拉窗口不跟着换。
 */
export function gridThumbnailWidth(): number {
  if (gridTier == null) {
    if (gridPixelsProvider == null) return STANDARD_THUMBNAIL_WIDTH;
    gridTier = thumbnailTierFor(gridPixelsProvider());
  }
  return gridTier;
}

/**
 * 【本版】网格格子 / 卡片封面的缩略图 URL（KQ-44：参考版 m2325 getRenderedImageUrl / m1725 capImageUrl 字节码为空，按已知部分自拟）：
 * 用 getScaledImageUrl 拼 `w=<本机档>&format=webp`。
 * 2026-11-24 起 w 固定 600（基础设施优化议案 B-03）：以前按 max(120, 显示宽 × pixelRatio) 算（m2176），后端对任何 w ≤ 600
 * 都回同一张 600 宽文件，不同机型 / 列宽却拼出不同的 w，Cloudflare 按 URL 分别缓存、命中率被摊薄；固定后不多下字节。
 * 2026-12-12 起后端分 400 / 600 / 900 三档，w 取本机档（gridThumbnailWidth）：仍只有三种 URL，CDN 命中率不摊薄。
 * 只处理 http(s) 的 `{ uri }`；已带 w / h 的、随包资源号、空值原样返回。
 */
export function gridThumbnailSource<T>(source: T): T | { uri: string } {
  if (source == null || typeof source !== 'object' || Array.isArray(source) || !('uri' in source)) return source;
  const uri = (source as { uri?: unknown }).uri;
  if (typeof uri !== 'string' || !/^https?:\/\//.test(uri) || hasImageSizeParams(uri)) return source;
  return { ...(source as object), uri: getScaledImageUrl(uri, gridThumbnailWidth()) };
}

/**
 * m1728 withGridSizeParams：w = round(列宽 × scale)，有原图宽就不超过原图宽；
 * 有原图宽高时 h 按原图比例算（至少 1），否则 h = w。scale 缺省 2。
 */
export function withGridSizeParams(url: string, columnWidth: number, scale = 2, media?: { width?: number | null; height?: number | null } | null): string {
  const scaled = Math.round(columnWidth * scale);
  const mediaWidth = media?.width ?? null;
  const mediaHeight = media?.height ?? null;
  const width = mediaWidth ? Math.min(scaled, mediaWidth) : scaled;
  const height = mediaWidth && mediaHeight ? Math.max(1, Math.round(width * (mediaHeight / mediaWidth))) : width;
  return withImageSizeParams(url, width, height);
}
