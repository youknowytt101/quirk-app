/**
 * 无限画布的常量和布局（m2720 常量、m2752 buildCanvasLayoutPage、m2735 getColumnStagger / 实例计算）。
 *
 * 世界坐标单位 = 缩放 1 时的 dp。
 * - 世界 9 列（CANVAS_COLUMN_COUNT），缩放 1 时屏幕上正好 4 列（VISIBLE_COLUMN_COUNT），列间距 WORLD_GAP（参考版 6；11-17 按用户要求改 2，12-16 改回 6）
 * - cardWidth = (屏宽 - 4 × WORLD_GAP) / 4，columnStride = cardWidth + WORLD_GAP，
 *   firstColumnX = -floor(9/2) × stride - cardWidth/2 → 世界原点 x=0 落在中间那列（第 4 列）的中线上
 * - 第 i 个格子放进 COLUMN_ORDER[i % 9] 列（4,5,3,6,2,7,1,8,0：从中间往两边交替），
 *   每列从 y=0 往下排，高 = cardWidth / 宽高比（夹到 [0.3, 10/3]），格子之间 WORLD_GAP
 * - 至少排 CANVAS_COLUMN_COUNT × 4 = 36 个格子（元素不够就循环用）
 * - 整张布局在两个方向上无限重复：横向每重复一次平移 cycleWidth = 9 × stride，
 *   纵向按每列自己的 cycleHeight 重复；横向第 repeatX 份整体再往下错开
 *   cycleHeight × ((repeatX mod 7) / 7)（getColumnStagger）
 */
import type { FeedElement } from '@quirk/data';
import { decode83, getHexColorFromBlurHash } from '@quirk/core/blurhashColor';
import { MOTION_DURATION } from '@quirk/tokens/tokens';

export const CANVAS_COLUMN_COUNT = 9;
export const VISIBLE_COLUMN_COUNT = 4;
export const WORLD_GAP = 6;
/** 缩放到这么大时按缩略图原始像素解码（平时按格子尺寸缩小解码，放大看会糊） */
export const SHARP_DECODE_SCALE = 1.75;
export const ATLAS_PAGE_FADE_MS = MOTION_DURATION.slow;
export const MIN_SCALE = 0.55;
export const INITIAL_SCALE = 1;
export const MAX_SCALE = 3.25;
/**
 * 捏合开启元素页（m2720 常量 + m2727 / m2728 canvasPinchGesture / canvasPinchFinalize，6e）：
 * 捏合开始时镜头缩放已 ≥ OPEN_VIEWER_ARM_SCALE 才「上膛」；上膛后继续放大，画面可越过 MAX_SCALE 一直放到 OPEN_VIEWER_SCALE，
 * 手指要求的缩放 ≥ OPEN_VIEWER_TRIGGER_SCALE 时松手就打开两指起点下的元素；没到阈值则回弹到 MAX_SCALE 内的镜头。
 */
export const OPEN_VIEWER_ARM_SCALE = 3;
export const OPEN_VIEWER_SCALE = 4.1;
export const OPEN_VIEWER_TRIGGER_SCALE = 4.4;
/** m2720：zoomOpenProgress 推到 1 时画布背景最低不透明度；聚焦格子之外的格子按 1 − p × (1 − 0.16) 淡出（KI-36） */
export const OPEN_VIEWER_BACKGROUND_MIN_OPACITY = 0.16;
/** m2728 松手回弹（已归档报告 C17）：withTiming 240ms bezier(0.22, 1, 0.36, 1) */
export const ZOOM_OPEN_RETURN_DURATION = MOTION_DURATION.slow;
export const CULLING_BUCKET_SIZE = 140;
/**
 * 加载更多（m2720 常量，m2756 useInfiniteCanvasPagination 用，6f-2）：
 * 每页 120 个元素；渲染元素到 2880 就不再拉；渲染页 < 2 时直接拉；镜头中心离上次锚点 ≥ 200 × scale 世界单位再拉。
 * 2026-12-24：预热从 4 页改 2 页（提前一页就够），进画布不再一下取 480 条推荐。
 */
export const CANVAS_PAGE_SIZE = 120;
export const CANVAS_MAX_RENDER_ELEMENTS = 2880;
export const CANVAS_WARM_RENDER_PAGE_COUNT = 2;
export const CANVAS_PAGINATION_DISTANCE = 200;
const MIN_LAYOUT_SLOTS = CANVAS_COLUMN_COUNT * 4;
const STAGGER_DIVISOR = 7;

/** 中间列先排，然后左右交替（m2752 模块级数组，过滤掉越界的下标） */
export const COLUMN_ORDER: number[] = (() => {
  const mid = Math.floor(CANVAS_COLUMN_COUNT / 2);
  const order = [mid];
  for (let d = 1; d <= mid; d++) order.push(mid + d, mid - d);
  return order.filter((c) => c >= 0 && c < CANVAS_COLUMN_COUNT);
})();

/**
 * 占位色（m2719 getElementLayoutInfo.placeholderColor = m2721 getBlurHashAverageColor(blurHash)：blurHash 的 DC 分量，
 * 即整张图的平均色）。没有 blurHash / 解不出时为 null，画的时候用主题 emptyCardBackground（原 renderPlaceholderColor ?? placeholderColor）
 */
export function getCanvasPlaceholderColor(element: Pick<FeedElement, 'blurHash'>): string | null {
  const hash = element.blurHash;
  if (hash == null || hash.length < 6 || decode83(hash.slice(2, 6)) == null) return null;
  return getHexColorFromBlurHash(hash);
}

/** m2719 宽高比下限 / 上限（getElementLayoutInfo：min(max(ratio, 0.3), 10 / 3)） */
const MIN_CANVAS_ASPECT_RATIO = 0.3;
const MAX_CANVAS_ASPECT_RATIO = 3.3333333333333335;

/** m2719 getElementLayoutInfo 的 aspectRatio：空、非有限数或 ≤ 0 用 1，否则夹到 [0.3, 10/3] */
export function getCanvasAspectRatio(element: Pick<FeedElement, 'aspectRatio'>) {
  const ratio = element.aspectRatio;
  if (ratio == null || !Number.isFinite(ratio) || ratio <= 0) return 1;
  return Math.min(Math.max(ratio, MIN_CANVAS_ASPECT_RATIO), MAX_CANVAS_ASPECT_RATIO);
}

/** m2752 getElementIndexForSource：聚焦格位放种子（focusElementIndex），其余按格位序号对元素数取模 */
export function getElementIndexForSource(slotIndex: number, elementCount: number, focusElementIndex: number | null, focusSourceIndex: number | null) {
  if (slotIndex === focusSourceIndex && focusElementIndex != null && focusElementIndex < elementCount) return focusElementIndex;
  return slotIndex % elementCount;
}

export type CanvasItem = {
  key: string;
  /** 在布局里的序号（第几个格子，原 sourceIndex），换页时按它取同一位置的元素 */
  slotIndex: number;
  /** 这个格位取第一页的第几个元素（原 elementIndex，getElementIndexForSource） */
  elementIndex: number;
  element: FeedElement;
  /** 平均色占位（null = 用主题 emptyCardBackground） */
  placeholderColor: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CanvasColumn = { index: number; x: number; cycleHeight: number; items: CanvasItem[] };

export type CanvasLayout = {
  cardWidth: number;
  columnStride: number;
  cycleWidth: number;
  columns: CanvasColumn[];
  /** m2752 viewportWidth（round 后比，判断能不能沿用上一份的格位） */
  viewportWidth: number;
};

/** 聚焦信息（原 dataset.focusElementIndex / focusSourceIndex，m2767 buildSimilarCanvasDataset） */
export type CanvasLayoutFocus = { focusElementIndex: number | null; focusSourceIndex: number | null };

/**
 * m2752 buildCanvasLayout / buildCanvasLayoutPage。
 * - 格子数 = max(元素数, 36, focusSourceIndex + 1)（getLayoutItemCount）；第 i 格放 COLUMN_ORDER[i % 9] 列，元素按 getElementIndexForSource 取
 * - 高 = 卡宽 / getCanvasAspectRatio（夹到 [0.3, 10/3]）
 * - 有聚焦、上一份布局不空、屏宽（round）一样时（shouldPreserveLayoutSlots）：同一格位沿用上一份的 x / y / 宽 / 高，只换图，
 *   所以点格子换成相似画布时周围的格子不挪位；上一份没有的格位接在该列已有格子下面
 * - 列循环高 = max(上一份同列的循环高, 本列最下沿 + 间距, 1)
 */
export function buildCanvasLayout(
  elements: FeedElement[],
  viewportWidth: number,
  focus: CanvasLayoutFocus | null = null,
  previous: CanvasLayout | null = null,
): CanvasLayout {
  const cardWidth = (viewportWidth - VISIBLE_COLUMN_COUNT * WORLD_GAP) / VISIBLE_COLUMN_COUNT;
  const columnStride = cardWidth + WORLD_GAP;
  const firstColumnX = -Math.floor(CANVAS_COLUMN_COUNT / 2) * columnStride - cardWidth / 2;
  const focusElementIndex = focus?.focusElementIndex ?? null;
  const focusSourceIndex = focus?.focusSourceIndex ?? null;
  const preserve =
    (focusElementIndex != null || focusSourceIndex != null) &&
    previous != null &&
    Math.round(previous.viewportWidth) === Math.round(viewportWidth) &&
    previous.columns.some((c) => c.items.length > 0);
  const previousItems = new Map<number, CanvasItem>();
  if (preserve) for (const column of previous.columns) for (const item of column.items) previousItems.set(item.slotIndex, item);
  const columns: CanvasColumn[] = Array.from({ length: CANVAS_COLUMN_COUNT }, (_, index) => ({
    index,
    x: preserve ? previous.columns[index].x : firstColumnX + index * columnStride,
    cycleHeight: 0,
    items: [],
  }));
  if (elements.length > 0) {
    const slots = Math.max(elements.length, MIN_LAYOUT_SLOTS, focusSourceIndex == null ? 0 : focusSourceIndex + 1);
    const bottoms = new Array<number>(CANVAS_COLUMN_COUNT).fill(0);
    for (let i = 0; i < slots; i++) {
      const elementIndex = getElementIndexForSource(i, elements.length, focusElementIndex, focusSourceIndex);
      const element = elements[elementIndex];
      if (element == null) continue;
      const columnIndex = COLUMN_ORDER[i % COLUMN_ORDER.length];
      const column = columns[columnIndex];
      const kept = previousItems.get(i);
      const width = kept?.width ?? cardWidth;
      const height = kept?.height ?? width / getCanvasAspectRatio(element);
      const y = kept?.y ?? bottoms[columnIndex];
      column.items.push({
        key: `${element.id}:${i}`,
        slotIndex: i,
        elementIndex,
        element,
        placeholderColor: getCanvasPlaceholderColor(element),
        x: kept?.x ?? column.x,
        y,
        width,
        height,
      });
      bottoms[columnIndex] = Math.max(bottoms[columnIndex], y + height + WORLD_GAP);
    }
    for (const column of columns) {
      if (column.items.length === 0) continue;
      const previousCycle = preserve ? previous.columns[column.index].cycleHeight : 0;
      column.cycleHeight = Math.max(previousCycle, bottoms[column.index], 1);
    }
  }
  return { cardWidth, columnStride, cycleWidth: CANVAS_COLUMN_COUNT * columnStride, columns, viewportWidth };
}

/**
 * 初始镜头中心（m2752 initialWorldCenterX / Y）：有聚焦格位（focusSourceIndex）就对准那个格子的中心；
 * 否则 X = (minX + maxX) / 2 = 0，Y = 中间那列（第 4 列）循环高的一半（m2753 getInitialWorldCenterY）
 */
export function getInitialWorldCenter(layout: CanvasLayout, focusSourceIndex: number | null) {
  if (focusSourceIndex != null) {
    for (const column of layout.columns) {
      const item = column.items.find((it) => it.slotIndex === focusSourceIndex);
      if (item != null) return { x: item.x + item.width / 2, y: item.y + item.height / 2 };
    }
  }
  return { x: 0, y: (layout.columns[Math.floor(CANVAS_COLUMN_COUNT / 2)]?.cycleHeight ?? 0) / 2 };
}

export type CanvasInstance = CanvasItem & {
  instanceKey: string;
  worldX: number;
  worldY: number;
  pageIndex: number;
  /** 原 renderElementIndex：实际显示的元素在数据集 elements 里的下标（点格子时当种子下标传出去） */
  renderElementIndex: number;
  /** m2736 renderPageOrdinal：所在重复份按「环」编号（原点 0，第 r 环 4 个方向 (r-1)×4+方向+1） */
  pageOrdinal: number;
  repeatX: number;
  repeatY: number;
};

/** 某个格子实例实际显示哪个元素（m2736 createCanvasItemInstance 的渲染部分） */
export type ResolveRender = (
  item: Pick<CanvasItem, 'slotIndex' | 'elementIndex'>,
  repeatX: number,
  repeatY: number,
) => { element: FeedElement; pageIndex: number; pageOrdinal: number; renderElementIndex: number } | null;

/** m2736 渲染格位缓存上限 */
const RENDER_SLOT_CACHE_LIMIT = 4096;
/** m2736 每环 4 个方向 */
const RING_DIRECTIONS = 4;

/** m2736 getRenderPageOrdinal：max(|rx|,|ry|) 为环半径；方向 右 0 / 下 1 / 左 2 / 上 3 */
export function getRenderPageOrdinal(repeatX: number, repeatY: number) {
  const radius = Math.max(Math.abs(repeatX), Math.abs(repeatY));
  if (radius === 0) return 0;
  const direction = Math.abs(repeatX) >= Math.abs(repeatY) ? (repeatX >= 0 ? 0 : 2) : repeatY >= 0 ? 1 : 3;
  return (radius - 1) * RING_DIRECTIONS + direction + 1;
}

/**
 * 加载更多后的格子分配（m2752 buildCanvasLayout + m2736 createCanvasItemInstance）：
 * - 布局几何只按第一页（layoutElementCount 个）排，renderElements = 全部已加载元素（≤ CANVAS_MAX_RENDER_ELEMENTS）
 * - 渲染页数 P = ceil(N / L)；实例所在页：序号 < P 用序号；否则 P ≤ 1 用 0；环半径 < P 用半径；否则 1 + mod(半径 - 1, P - 1)
 * - 元素下标 = 页起点 + mod(格子 elementIndex, 页内数量)（页是空的就按全部元素取模）；elementIndex 是布局给的（聚焦格位 = 种子）
 * - 分配结果按 sourceIndex:repeatX:repeatY 缓存（上限 4096，超出淘汰最早），元素 id 还对得上就沿用，所以看过的格子不换图；
 *   布局签名变（换数据集 / 换第一页 / 屏宽变）时清空（m2736 prepareRenderSlotCache）
 */
export function createRenderResolver(
  getRenderElements: () => FeedElement[],
  getLayoutElementCount: () => number,
  getFocus: () => CanvasLayoutFocus = () => ({ focusElementIndex: null, focusSourceIndex: null }),
) {
  const assignments = new Map<string, { elementId: string; renderElementIndex: number; renderPageIndex: number }>();
  const resolve: ResolveRender = ({ slotIndex, elementIndex: layoutElementIndex }, repeatX, repeatY) => {
    const render = getRenderElements();
    const n = render.length;
    if (n === 0) return null;
    const l = Math.max(getLayoutElementCount(), 1);
    const pageOrdinal = getRenderPageOrdinal(repeatX, repeatY);
    // m2736 createCanvasItemInstance → getFocusedRenderElementIndex：聚焦格位（sourceIndex === focusSourceIndex）
    // 在每一份重复、每一页都直接显示种子（focusElementIndex），不进分配缓存——点中的格子换数据集、来新页都不会换图
    const { focusElementIndex, focusSourceIndex } = getFocus();
    if (slotIndex === focusSourceIndex && focusElementIndex != null && focusElementIndex >= 0 && focusElementIndex < n) {
      return { element: render[focusElementIndex], pageIndex: 0, pageOrdinal, renderElementIndex: focusElementIndex };
    }
    const key = slotIndex + ':' + repeatX + ':' + repeatY;
    const cached = assignments.get(key);
    if (cached) {
      const element = render[cached.renderElementIndex];
      if (element != null && element.id === cached.elementId) {
        return { element, pageIndex: cached.renderPageIndex, pageOrdinal, renderElementIndex: cached.renderElementIndex };
      }
      assignments.delete(key);
    }
    const pageCount = Math.max(Math.ceil(n / l), 1);
    let pageIndex: number;
    if (pageOrdinal < pageCount) pageIndex = pageOrdinal;
    else if (pageCount <= 1) pageIndex = 0;
    else {
      const radius = pageOrdinal === 0 ? 0 : Math.floor((pageOrdinal - 1) / RING_DIRECTIONS) + 1;
      pageIndex = radius < pageCount ? radius : 1 + positiveModulo(radius - 1, pageCount - 1);
    }
    const start = pageIndex * l;
    const pageLength = Math.max(0, Math.min(l, n - start));
    const elementIndex = layoutElementIndex;
    const renderElementIndex = pageLength !== 0 ? start + positiveModulo(elementIndex, pageLength) : positiveModulo(elementIndex, n);
    const element = render[renderElementIndex];
    if (element == null) return null;
    assignments.set(key, { elementId: element.id, renderElementIndex, renderPageIndex: pageIndex });
    if (assignments.size > RENDER_SLOT_CACHE_LIMIT) {
      const oldest = assignments.keys().next().value;
      if (oldest != null) assignments.delete(oldest);
    }
    return { element, pageIndex, pageOrdinal, renderElementIndex };
  };
  return { resolve, clear: () => assignments.clear() };
}

/** m2736 getCanvasRenderPageCount */
export function getRenderPageCount(renderElementCount: number, layoutElementCount: number) {
  return Math.ceil(renderElementCount / Math.max(layoutElementCount, 1));
}

function positiveModulo(value: number, mod: number) {
  return ((value % mod) + mod) % mod;
}

/**
 * 视图槽位（同列表回收）：留在范围里的格子保持原槽位，离开的槽位让给新进来的。
 * 组件按槽位做 key，拖动时原生视图只换位置和图，不拆了重建。
 */
export function assignViewSlots(previous: ReadonlyMap<string, number>, instances: readonly { instanceKey: string }[]) {
  const next = new Map<string, number>();
  for (const it of instances) {
    const slot = previous.get(it.instanceKey);
    if (slot != null) next.set(it.instanceKey, slot);
  }
  const used = new Set(next.values());
  const free: number[] = [];
  let top = 0;
  for (const slot of previous.values()) {
    if (!used.has(slot)) free.push(slot);
    top = Math.max(top, slot + 1);
  }
  free.sort((a, b) => b - a);
  for (const it of instances) {
    if (!next.has(it.instanceKey)) next.set(it.instanceKey, free.pop() ?? top++);
  }
  return next;
}

/** 落在世界矩形里的所有格子实例（原 getVisibleCanvasInstances 的简化版） */
export function getVisibleInstances(
  layout: CanvasLayout,
  rect: { left: number; top: number; right: number; bottom: number },
  resolveRender?: ResolveRender,
): CanvasInstance[] {
  const out: CanvasInstance[] = [];
  const { cycleWidth } = layout;
  const minRepeatX = Math.floor((rect.left - layout.columns[CANVAS_COLUMN_COUNT - 1].x - layout.cardWidth) / cycleWidth);
  const maxRepeatX = Math.ceil((rect.right - layout.columns[0].x) / cycleWidth);
  for (let repeatX = minRepeatX; repeatX <= maxRepeatX; repeatX++) {
    for (const column of layout.columns) {
      const colX = column.x + repeatX * cycleWidth;
      if (colX + layout.cardWidth < rect.left || colX > rect.right) continue;
      const h = column.cycleHeight;
      if (h <= 0) continue;
      const stagger = (h * positiveModulo(repeatX, STAGGER_DIVISOR)) / STAGGER_DIVISOR;
      const minRepeatY = Math.floor((rect.top - stagger - h) / h);
      const maxRepeatY = Math.ceil((rect.bottom - stagger) / h);
      for (let repeatY = minRepeatY; repeatY <= maxRepeatY; repeatY++) {
        const offsetY = repeatY * h + stagger;
        for (const item of column.items) {
          const y = item.y + offsetY;
          if (y + item.height < rect.top || y > rect.bottom) continue;
          const render = resolveRender?.(item, repeatX, repeatY);
          const element = render?.element ?? item.element;
          out.push({
            ...item,
            element,
            placeholderColor: element === item.element ? item.placeholderColor : getCanvasPlaceholderColor(element),
            instanceKey: `${item.slotIndex}:${repeatX}:${column.index}:${repeatY}`,
            worldX: colX,
            worldY: y,
            pageIndex: render?.pageIndex ?? 0,
            renderElementIndex: render?.renderElementIndex ?? item.elementIndex,
            pageOrdinal: render?.pageOrdinal ?? getRenderPageOrdinal(repeatX, repeatY),
            repeatX,
            repeatY,
          });
        }
      }
    }
  }
  return out;
}

/**
 * 镜头换桶重算可见格子时，沿用上一轮还对得上的实例对象（m2746 preserveVisibleInstanceIdentity / shouldPreserveInstance）：
 * 同一 instanceKey、同一元素、位置大小没变就返回旧对象，memo 的格子组件就不重渲染。
 * 只在桶变化、新页到达、换数据集时跑；返回的 Map 给下一轮用。
 */
export function preserveInstanceIdentity(previous: ReadonlyMap<string, CanvasInstance>, next: CanvasInstance[]) {
  const map = new Map<string, CanvasInstance>();
  let reusedAll = next.length === previous.size;
  const instances = next.map((it) => {
    const prev = previous.get(it.instanceKey);
    const keep =
      prev != null &&
      prev.element === it.element &&
      prev.worldX === it.worldX &&
      prev.worldY === it.worldY &&
      prev.width === it.width &&
      prev.height === it.height &&
      prev.pageIndex === it.pageIndex &&
      prev.placeholderColor === it.placeholderColor;
    const out = keep ? prev : it;
    if (!keep) reusedAll = false;
    map.set(out.instanceKey, out);
    return out;
  });
  return { instances, map, unchanged: reusedAll };
}

/**
 * 布局用的元素（m2752：几何只按前 CANVAS_PAGE_SIZE 个排）。上次用的那些 id 还在开头就沿用上次的数组，
 * 加载更多（后面追加）时布局和格位分配缓存都不重建，看过的格子不换图。第一页滤掉文字帖后常不满一页，所以不能要求个数相同。
 */
export function getLayoutElements(previous: FeedElement[] | null, elements: FeedElement[]) {
  const count = Math.min(elements.length, CANVAS_PAGE_SIZE);
  if (previous != null && (previous.length === count || (previous.length >= MIN_LAYOUT_SLOTS && previous.length < count))) {
    let same = true;
    for (let i = 0; i < previous.length; i++) {
      if (previous[i].id !== elements[i].id) {
        same = false;
        break;
      }
    }
    if (same) return previous;
  }
  return elements.length <= CANVAS_PAGE_SIZE ? elements : elements.slice(0, CANVAS_PAGE_SIZE);
}

/** 世界矩形里的实例（m2738 getInstancesInViewport，参考版建图集时外扩 0，只看真正在屏幕上的） */
export function isInstanceInRect(it: CanvasInstance, rect: { left: number; top: number; right: number; bottom: number }) {
  return it.worldX + it.width >= rect.left && it.worldX <= rect.right && it.worldY + it.height >= rect.top && it.worldY <= rect.bottom;
}

/** 点中的格子（原 hitTestCanvas） */
export function hitTest(instances: CanvasInstance[], worldX: number, worldY: number) {
  return instances.find((it) => worldX >= it.worldX && worldX <= it.worldX + it.width && worldY >= it.worldY && worldY <= it.worldY + it.height) ?? null;
}

/**
 * 某格位在第 repeatX / repeatY 份重复里的中心世界坐标（原 getCanvasItemInstance + getCanvasItemInstanceCenter，
 * m2754 usePreserveFocusedCanvasPosition 用它算新旧布局里同一种子的位移）。
 */
export function getSlotCenter(layout: CanvasLayout, slotIndex: number, repeatX: number, repeatY: number) {
  const column = layout.columns[COLUMN_ORDER[slotIndex % COLUMN_ORDER.length]];
  const item = column.items.find((it) => it.slotIndex === slotIndex);
  if (item == null) return null;
  const h = column.cycleHeight;
  const stagger = (h * positiveModulo(repeatX, STAGGER_DIVISOR)) / STAGGER_DIVISOR;
  return {
    x: column.x + repeatX * layout.cycleWidth + layout.cardWidth / 2,
    y: item.y + repeatY * h + stagger + item.height / 2,
  };
}
