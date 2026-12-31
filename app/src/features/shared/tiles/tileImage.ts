/**
 * 【本版新增 2026-11-21】瀑布流格子（MasonryTile）的图片源与预取源，两边必须是同一个 URL + 同一个 cacheKey。
 *
 * 之前各网格的预取取的是元素原图 URL（uriOfImageSource(element.image)）、不带键，格子显示的却是 600 宽缩略图、
 * 按 `元素 id:thumb` 缓存：预取下了几 MB 的原图，格子一张也用不上。
 * X 的做法同理：预取请求和显示请求用同一套 URL 改写和缓存键（com.x.media.imageloader.d / j）。
 */
import type { FeedElement } from '@quirk/data';
import { STANDARD_THUMBNAIL_WIDTH, gridThumbnailSource, gridThumbnailWidth } from '@quirk/core/imageUrl';
import { uriOfImageSource } from '../../../utils/imagePrefetch';
import { isTileMounted } from './tileLoadEvents';

/**
 * 各网格挂载时预取（useImagePrefetch，参考版取前 6 张）的起点。【本版 2026-11-21 复查】从第 6 张起：
 * 前 6 张就是首屏正在显示的格子，预取请求和视图请求在 Glide 里是两个任务（模型不同），会并发把同一张下两遍
 */
export const GRID_PREFETCH_START_INDEX = 6;

/**
 * 格子缩略图的磁盘缓存键（11-19 起，见 MasonryTile）。2026-12-12 起缩略图分档（@quirk/core/imageUrl gridThumbnailWidth）：
 * 标准档 600 沿用老键 `id:thumb`（已缓存的照样命中），其他档带上宽度 `id:thumb400` / `id:thumb900`，不和 600 的混。
 */
export const tileThumbCacheKey = (elementId: string) => {
  const width = gridThumbnailWidth();
  return width === STANDARD_THUMBNAIL_WIDTH ? `${elementId}:thumb` : `${elementId}:thumb${width}`;
};

/**
 * 格子预取源：只取元素自带的图（没有图 URL 的，比如已下架，自然跳过），
 * 文字 / 笔记元素格子不画图，也跳过。
 */
export function tilePrefetchSource(element: FeedElement): { uri: string; cacheKey: string } | null {
  if (element.text) return null;
  const thumbnail = gridThumbnailSource(element.image);
  const uri = uriOfImageSource(thumbnail);
  return uri ? { uri, cacheKey: tileThumbCacheKey(element.id) } : null;
}

/** 格子画不画图（和预取源同一条规则：文字元素、没有图 URL 的都不画）。首屏闸门、空白格子统计按它挑格子 */
export const hasTileImage = (element: FeedElement) => tilePrefetchSource(element) != null;

/**
 * 给随滚动预取（useScrollAheadImagePrefetch）的 getUri。【本版 2026-12-12】跳过正挂着的格子（tileLoadEvents）：
 * 列表缓冲区里的格子已经在自己加载，再预取会和它同时在途、同一张图下两遍。
 */
export const tilePrefetchGetter = (element: FeedElement) => (isTileMounted(element.id) ? null : tilePrefetchSource(element));

/**
 * 看图页原图的占位：同一元素的网格缩略图（`id:thumb` 键，刚在网格里显示过，多半已在磁盘）。
 * 和格子同一个 URL（w 固定 600）、同一个键。2026-12-12 起 w 是本机档（gridThumbnailWidth）、键是 tileThumbCacheKey，仍和格子一致。
 * 没有图 URL（随包资源号 / 已下架）返回 null。
 */
export function tileThumbnailPlaceholder(elementId: string, source: unknown): { uri: string; cacheKey: string } | null {
  const uri = uriOfImageSource(gridThumbnailSource(source));
  return uri ? { uri, cacheKey: tileThumbCacheKey(elementId) } : null;
}
