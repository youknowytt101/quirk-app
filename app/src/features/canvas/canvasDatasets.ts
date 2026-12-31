/**
 * 画布数据集的纯函数（2026-11-22 照参考版补）：
 * - toCanvasElements（m2159）：去掉没有媒体的链接元素和纯文字帖（2026-12-24 用户定画布不显示），全都留下时返回原数组（WeakMap 记住结果）
 * - 入口交接（m2158 createCanvasEntryHandoff / peekCanvasEntryHandoff / clearCanvasEntryHandoff）：
 *   元素页「查看画布」把当前元素放进进程内 Map，画布页按 handoffId 取出来当种子，免得再请求一次
 * - buildElementCanvasDataset（m2763 loadElementCanvasDataset 的组装部分）：种子在第 0 个，后面接相似元素（去掉种子），截到 120；
 *   focusElementIndex 0 / focusSourceIndex 0（种子在第 0 格，镜头对准它）；key `element:<id>:<requestAt ?? 0>`。
 *   种子上不了画布（从文字帖点「查看画布」）时只摆相似内容，不聚焦
 * - buildSimilarCanvasDataset（m2767）：相似结果去掉种子后取前 119 个，种子插回 min(insertIndex, len)；
 *   focusElementIndex = 插入位置、focusSourceIndex = 被点的格位；key `similar:<id>:<requestId>`；带 nextPageCursor 可以翻页
 * - mergeCanvasPageElements / resolveNextCanvasPageCursor（m2766）：翻页按 id 去重追加；新游标和旧的一样就当没有下一页
 * - buildElementsCanvasDataset（m2763）：入口页交接来的那批元素，截到 120；没有交接或是空的 → null。key = datasetKey ?? `elements:<handoffId>`
 * - buildClusterCanvasDataset（m2763 loadClusterCanvasDataset）：交接里有元素就用（截 120），否则 ClusterCanvasEntry
 *   （clusterConnections pageSize 120、network-only）那一页；key `cluster:<clusterId>:<requestAt ?? 0>`；有 nextPageCursor 可翻页
 *   （loadClusterCanvasPage）。sourceTitle = 合集名
 * - buildUserCanvasDataset（m2763 loadUserCanvasDataset）：userPublicElements pageSize 120、network-only；key `user:<userId>:<requestAt ?? 0>`，
 *   可翻页（loadUserCanvasPage）
 * 参考版 cluster / user 还带 interactionSource（CollectionOwn/Other、ProfileOwn/Other），elements 带交接里的；画布打开元素页一律用 Canvas，
 * 本版没有别处用到，不带。
 */
import type { FeedElement } from '@quirk/data';
import type { ElementDetails } from '@quirk/data/models/element';
import { getLinkFallbackDomain } from '../../components/linkElementRules';
import { CANVAS_PAGE_SIZE } from './canvasLayout';

/** m2159 isCanvasElement */
export function isCanvasElement(element: FeedElement) {
  return element.text == null && getLinkFallbackDomain(element) == null;
}

const canvasElementsCache = new WeakMap<FeedElement[], FeedElement[]>();

/** m2159 toCanvasElements */
export function toCanvasElements(elements: FeedElement[]) {
  const cached = canvasElementsCache.get(elements);
  if (cached != null) return cached;
  const out = elements.every(isCanvasElement) ? elements : elements.filter(isCanvasElement);
  canvasElementsCache.set(elements, out);
  return out;
}

export type CanvasEntryHandoff = { elements: FeedElement[]; seedElement?: FeedElement | null; cluster?: { name: string | null } | null };

const handoffs = new Map<string, CanvasEntryHandoff>();
let handoffCounter = 0;

/** m2158 createCanvasEntryHandoff：id `canvas-handoff:<Date.now()>:<序号>`，elements 过 toCanvasElements */
export function createCanvasEntryHandoff(handoff: CanvasEntryHandoff) {
  const id = `canvas-handoff:${Date.now()}:${handoffCounter}`;
  handoffCounter += 1;
  handoffs.set(id, { ...handoff, elements: toCanvasElements(handoff.elements) });
  return id;
}

export function peekCanvasEntryHandoff(id: string | null | undefined) {
  return id != null ? (handoffs.get(id) ?? null) : null;
}

export function clearCanvasEntryHandoff(id: string) {
  handoffs.delete(id);
}

/** m2763 getSeedFromHandoff：交接里的 seedElement 对得上就用它，否则在 elements 里按 id 找 */
export function getSeedFromHandoff(handoff: CanvasEntryHandoff | null, elementId: string) {
  if (handoff?.seedElement != null && handoff.seedElement.id === elementId) return handoff.seedElement;
  return handoff?.elements.find((e) => e.id === elementId) ?? null;
}

export type CanvasDataset = {
  key: string;
  source: 'for-you' | 'element' | 'similar' | 'cluster' | 'user' | 'elements';
  elements: FeedElement[];
  focusElementIndex: number | null;
  focusSourceIndex: number | null;
  /** 相似画布的种子（原 seedElementId） */
  seedElementId?: string | null;
  /** 相似 / 合集 / 用户画布的下一页游标（原 nextPageCursor） */
  nextPageCursor?: string | null;
  /** 原 sourceTitle（合集名 / 入口页标题；参考版只拿来当分享标题） */
  sourceTitle?: string | null;
};

/** m2763 buildElementsCanvasDataset */
export function buildElementsCanvasDataset({
  datasetKey,
  handoff,
  handoffId,
  title,
}: {
  datasetKey: string | null | undefined;
  handoff: CanvasEntryHandoff | null;
  handoffId: string | null | undefined;
  title: string | null | undefined;
}): CanvasDataset | null {
  if (handoff == null || handoff.elements.length === 0) return null;
  return {
    key: datasetKey ?? `elements:${handoffId}`,
    source: 'elements',
    elements: handoff.elements.slice(0, CANVAS_PAGE_SIZE),
    focusElementIndex: null,
    focusSourceIndex: null,
    sourceTitle: title ?? null,
  };
}

/** m2763 loadClusterCanvasDataset 的组装：elements 已经过 toCanvasElements（交接的在建交接时过，网络的在这里过）；空的 → null */
export function buildClusterCanvasDataset({
  clusterId,
  elements,
  nextPageCursor,
  requestAt,
  title,
}: {
  clusterId: string;
  elements: FeedElement[];
  nextPageCursor: string | null;
  requestAt: number | null | undefined;
  title: string | null | undefined;
}): CanvasDataset | null {
  const items = toCanvasElements(elements);
  if (items.length === 0) return null;
  return {
    key: `cluster:${clusterId}:${requestAt ?? 0}`,
    source: 'cluster',
    elements: items.slice(0, CANVAS_PAGE_SIZE),
    focusElementIndex: null,
    focusSourceIndex: null,
    nextPageCursor,
    sourceTitle: title ?? null,
  };
}

/** m2763 loadUserCanvasDataset 的组装；空的 → null */
export function buildUserCanvasDataset({
  userId,
  elements,
  nextPageCursor,
  requestAt,
}: {
  userId: string;
  elements: FeedElement[];
  nextPageCursor: string | null;
  requestAt: number | null | undefined;
}): CanvasDataset | null {
  const items = toCanvasElements(elements);
  if (items.length === 0) return null;
  return {
    key: `user:${userId}:${requestAt ?? 0}`,
    source: 'user',
    elements: items,
    focusElementIndex: null,
    focusSourceIndex: null,
    nextPageCursor,
  };
}

/** m2763 loadElementCanvasDataset 的组装；种子和相似内容都上不了画布时返回 null */
export function buildElementCanvasDataset(seed: FeedElement, similar: FeedElement[], requestAt: number | null | undefined): CanvasDataset | null {
  const rest = toCanvasElements(similar).filter((e) => e.id !== seed.id);
  const shown = isCanvasElement(seed);
  if (!shown && rest.length === 0) return null;
  return {
    key: `element:${seed.id}:${requestAt ?? 0}`,
    source: 'element',
    elements: (shown ? [seed, ...rest] : rest).slice(0, CANVAS_PAGE_SIZE),
    focusElementIndex: shown ? 0 : null,
    focusSourceIndex: shown ? 0 : null,
    seedElementId: seed.id,
  };
}

/** m2767 getSimilarPageElements + buildSimilarCanvasDataset */
export function buildSimilarCanvasDataset({
  seed,
  sourceIndex,
  insertIndex,
  requestId,
  similar,
  nextPageCursor,
}: {
  seed: FeedElement;
  sourceIndex: number;
  insertIndex: number;
  requestId: number;
  similar: FeedElement[];
  nextPageCursor: string | null;
}): CanvasDataset {
  const items = toCanvasElements(similar)
    .filter((e) => e.id !== seed.id)
    .slice(0, CANVAS_PAGE_SIZE - 1);
  const at = Math.min(insertIndex, items.length);
  items.splice(at, 0, seed);
  return {
    key: `similar:${seed.id}:${requestId}`,
    source: 'similar',
    elements: items,
    focusElementIndex: at,
    focusSourceIndex: sourceIndex,
    seedElementId: seed.id,
    nextPageCursor,
  };
}

/** m2766 mergeCanvasPageElements：新页里已有的 id 去掉；没有新的就返回原数组 */
export function mergeCanvasPageElements(current: FeedElement[], page: FeedElement[]) {
  const ids = new Set(current.map((e) => e.id));
  const fresh = page.filter((e) => !ids.has(e.id));
  return fresh.length === 0 ? current : [...current, ...fresh];
}

/** m2766 resolveNextCanvasPageCursor：新游标和请求用的一样（服务端原地踏步）就当没有下一页 */
export function resolveNextCanvasPageCursor(requestedCursor: string | null, nextCursor: string | null | undefined) {
  return nextCursor !== requestedCursor ? (nextCursor ?? null) : null;
}

/** 元素详情 → 画布格子用的元素（m2763 resolveElementById → mapElementTileToMasonryElement 的近似）；没有图也不是文字元素时 null */
export function feedElementFromDetails(details: ElementDetails): FeedElement | null {
  const image = details.images[0];
  if (image == null && details.text == null) return null;
  return {
    id: details.id,
    image: image ?? { uri: '' },
    aspectRatio: details.aspectRatio,
    mediaCount: Math.max(1, details.images.length),
    isVideo: details.isVideo,
    text: details.text,
    link: details.link,
    nsfw: details.nsfw,
    aiGenerated: details.aiGenerated,
  };
}
