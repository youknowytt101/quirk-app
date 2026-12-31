/**
 * 画布的进程内缓存（m2762，静态分析 1158018 起）+ For You 数据集取哪份元素（m2765 getActiveForYouElements / buildForYouCanvasDataset）。
 *
 * 参考版是模块级变量，各只存一份，不落盘：
 * - 元素：cachedElements + cachedUserId。userId 对不上（换号 / 登出）就当没有；canUseForYouElements = 没存过或存的是同一个人
 * - 镜头：cachedCamera + cachedCameraKey（getCanvasCameraCacheKey：`<userId>:for-you` / `:element:<elementId>` / `:cluster:<clusterId>` /
 *   `:user:<userId>` / `:elements:<datasetKey ?? handoffId>`）。打开元素页时写（m2717 t8 → cacheCamera），再进画布时当 initialCamera
 * - resetCachedCanvas(userId = null)：两份都清，元素的属主记成传进来的 userId
 */
import type { FeedElement } from '@quirk/data';

export type CanvasCamera = { camX: number; camY: number; scale: number };

/** m2766 EMPTY_CANVAS_ELEMENTS */
export const EMPTY_CANVAS_ELEMENTS: FeedElement[] = [];

let cachedCamera: CanvasCamera | null = null; // slot1
let cachedCameraKey: string | null = null; // slot2
let cachedElements: FeedElement[] = EMPTY_CANVAS_ELEMENTS; // slot3
let cachedUserId: string | null = null; // slot4

export function resetCachedCanvas(userId: string | null = null) {
  cachedCamera = null;
  cachedCameraKey = null;
  cachedElements = EMPTY_CANVAS_ELEMENTS;
  cachedUserId = userId;
}

/** 画布入口（原 route.params.source，缺省 for-you） */
export type CanvasEntry =
  | { source: 'for-you' }
  | { source: 'element'; elementId: string }
  | { source: 'cluster'; clusterId: string }
  | { source: 'user'; userId: string }
  | { source: 'elements'; datasetKey: string | null; handoffId: string | null };

/** 原 getCanvasCameraCacheKey（m2762） */
export function getCanvasCameraCacheKey(userId: string | null | undefined, entry: CanvasEntry = { source: 'for-you' }) {
  if (userId == null) return null;
  switch (entry.source) {
    case 'element':
      return `${userId}:element:${entry.elementId}`;
    case 'cluster':
      return `${userId}:cluster:${entry.clusterId}`;
    case 'user':
      return `${userId}:user:${entry.userId}`;
    case 'elements':
      return `${userId}:elements:${entry.datasetKey ?? entry.handoffId}`;
    default:
      return `${userId}:for-you`;
  }
}

export function getCachedCanvasCamera(key: string | null | undefined) {
  return key != null && cachedCameraKey === key ? cachedCamera : null;
}

export function setCachedCanvasCamera(key: string, camera: CanvasCamera) {
  cachedCameraKey = key;
  cachedCamera = camera;
}

export function getCachedCanvasElements(userId: string | null | undefined) {
  return userId != null && cachedUserId === userId ? cachedElements : EMPTY_CANVAS_ELEMENTS;
}

export function setCachedCanvasElements(userId: string, elements: FeedElement[]) {
  cachedUserId = userId;
  cachedElements = elements;
}

export function canUseForYouElements(userId: string | null | undefined) {
  return userId != null && (cachedUserId == null || cachedUserId === userId);
}

/**
 * m2765 getActiveForYouElements：
 * - 能用实时 For You、没冻结、实时的比留着的多 → 用实时的
 * - 否则留着的不空 → 用留着的（画布不会因为 For You 后台刷新换成另一批而整屏换图）
 * - 都没有 → 能用实时就实时，不然用缓存
 * 冻结（freezeForYouElements）= 有种子 / 相似画布 / 相似请求中（m2717）。
 */
export function getActiveForYouElements({
  cachedElements: cached,
  canUseLiveForYouElements,
  forYouElements,
  freezeForYouElements,
  retainedCanvasElements,
}: {
  cachedElements: FeedElement[];
  canUseLiveForYouElements: boolean;
  forYouElements: FeedElement[];
  freezeForYouElements: boolean;
  retainedCanvasElements: FeedElement[];
}) {
  if (canUseLiveForYouElements && !freezeForYouElements && forYouElements.length > retainedCanvasElements.length) return forYouElements;
  if (retainedCanvasElements.length > 0) return retainedCanvasElements;
  return canUseLiveForYouElements ? forYouElements : cached;
}
