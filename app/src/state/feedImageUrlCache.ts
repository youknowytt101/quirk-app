/**
 * For You 首屏图片 URL 持久化与冷启动预热（m2759 saveFeedImageUrls + m540，S6 / F6）。
 *
 * MMKV 实例 `feed-image-url-cache`，键 `feed-images-<userId>`，值是 URL 数组 JSON。
 * - saveFeedImageUrls(userId, elements)：取前 FEED_IMAGE_PREWARM_LIMIT(4) 个元素，可预取（isPrefetchableElement）的取图片 URL，
 *   参考版 URL 没带尺寸参数时按 withGridSizeParams(url, 300, FEED_IMAGE_SCALE 1.5, 原图尺寸) 缩放；去掉空值，非空才写
 * - prewarmFeedImages(userId)（m540，入口模块里、启动屏 preventAutoHideAsync 之后执行）：
 *   读出 URL 列表，前 4 个非空时 prefetchDisk。整段 try/catch 吞错
 *
 * 本版：元素图片 URL 解析 / 网格缩放没迁（KQ-44，m1725 / m2176 的函数体字节码为空）。
 * 【2026-11-21】存的从「元素原图 uri」改成「格子显示的缩略图 URL + `id:thumb` 键」（调用方按 home/tileImage tilePrefetchSource 算好传进来）：
 * 原来每次冷启动预热 4 张原图，格子用的却是缩略图键，一张也命中不了。
 * 旧格式（字符串 URL 数组）读到就跳过，下次保存时覆盖。随包资源号没有 uri，调用方给 null，不写。
 * 2026-12-12 缩略图分档后，存的是保存那次会话的档（URL 的 w 和 `id:thumb…` 键成对）：本机档变了（升级后第一次冷启动的
 * 非 600 档设备、网页版换了窗口宽 / 像素密度）的那一次预热命中不了格子，白下 4 张；下次保存就对上了。
 */
import { prefetchDisk } from '../utils/imagePrefetch';
import { getStorage } from '@quirk/core/storage';

/** m617 FEED_IMAGE_PREWARM_LIMIT */
export const FEED_IMAGE_PREWARM_LIMIT = 4;
/** m617 FEED_IMAGE_SCALE（本版暂未用到：网格缩放参数随 KQ-44 再接） */
export const FEED_IMAGE_SCALE = 1.5;

const storage = () => getStorage('feed-image-url-cache');
const keyOf = (userId: string) => `feed-images-${userId}`;

export type FeedImagePrewarmSource = { uri: string; cacheKey: string };

const isPrewarmSource = (value: unknown): value is FeedImagePrewarmSource =>
  value != null &&
  typeof value === 'object' &&
  typeof (value as { uri?: unknown }).uri === 'string' &&
  (value as { uri: string }).uri !== '' &&
  typeof (value as { cacheKey?: unknown }).cacheKey === 'string';

/** m2759 saveFeedImageUrls（本版：传的是前 4 个元素算好的预取源，null = 不可预取，跳过） */
export function saveFeedImageUrls(userId: string, sources: readonly (FeedImagePrewarmSource | null)[]) {
  const entries = sources.slice(0, FEED_IMAGE_PREWARM_LIMIT).filter(isPrewarmSource);
  if (entries.length > 0) storage().set(keyOf(userId), JSON.stringify(entries));
}

/** m540：冷启动预热上次保存的首屏图片 */
export function prewarmFeedImages(userId: string | null | undefined) {
  try {
    if (!userId) return;
    const raw = storage().getString(keyOf(userId));
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    const entries = (Array.isArray(parsed) ? parsed : []).filter(isPrewarmSource).slice(0, FEED_IMAGE_PREWARM_LIMIT);
    if (entries.length > 0) void prefetchDisk(entries);
  } catch {
    // 参考版整段 try/catch 吞错
  }
}

export function clearFeedImageUrls(userId: string) {
  storage().remove(keyOf(userId));
}
