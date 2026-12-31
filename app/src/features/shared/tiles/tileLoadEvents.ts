/**
 * 格子出图事件和挂载登记（2026-12-12，【本版新增】参考版无对应模块）。MasonryTile 在这里记两件事：
 * - 出图或失败（「有结果」）：For You 的首屏闸门（features/home/useFirstScreenGate）据此判断首屏的图是不是都有结果了
 * - 当前挂着哪些元素的格子：随滚动预取跳过它们（tileImage tilePrefetchGetter）。挂着的格子自己在以高优先级加载，
 *   预取（落盘、不带尺寸）和格子（按格子尺寸）在 Glide 里是两个请求，同时在途时同一张图会下两遍
 * 只记元素 id；「有结果」上限 SETTLED_IDS_LIMIT，超了清空重来（只会让闸门多等一会儿，不会放错）。
 */
const SETTLED_IDS_LIMIT = 3000;

const settled = new Set<string>();
const listeners = new Set<(elementId: string) => void>();
/** 元素 id → 挂着的格子数（同一元素可能同时出现在两个网格里） */
const mounted = new Map<string, number>();

/** 格子出图或失败 */
export function markTileSettled(elementId: string) {
  if (settled.size >= SETTLED_IDS_LIMIT) settled.clear();
  settled.add(elementId);
  for (const listener of listeners) listener(elementId);
}

export function isTileSettled(elementId: string): boolean {
  return settled.has(elementId);
}

/** 订阅；返回取消订阅 */
export function onTileSettled(listener: (elementId: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 格子开始显示某元素；返回「不再显示」（换元素或卸载时调） */
export function markTileMounted(elementId: string): () => void {
  mounted.set(elementId, (mounted.get(elementId) ?? 0) + 1);
  return () => {
    const n = (mounted.get(elementId) ?? 1) - 1;
    if (n <= 0) mounted.delete(elementId);
    else mounted.set(elementId, n);
  };
}

export function isTileMounted(elementId: string): boolean {
  return mounted.has(elementId);
}
