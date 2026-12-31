/**
 * 随滚动预取的纯计算（useScrollAheadImagePrefetch 用；不碰原生模块，单测直接跑）。
 *
 * 参考版 m3238 getScrollAheadPrefetchStartIndex：可见最大名次 i（没有可见项为 -1 → 起点 0），段长 limit（缺省 6，至少 1），
 * 起点 = (floor(i / limit) + 1) × limit，再取 [起点, 起点 + limit)。limit 6 时停在 0–5 取 6–11，滚到 7 取 12–17。
 * 2026-12-12 起本版改成滑动窗口：从可见最下面一格往后取 N 格，N 按网络预算和滑速定（【本版】，见下）。
 *
 * 网络预算：
 * - Wi-Fi / 有线：基础 12 格，滑得快时最多 36 格。12 沿用 2026-11-21 起 For You 的一次 12 格（两列约两屏；参考版缺省 6）
 * - 移动网络：基础 6、最多 12（省用户流量）
 * - 网页版浏览器开了省流量（navigator.connection.saveData）或 2G：不预取；3G 按移动网络
 * - 断网：不预取
 * - 其他 / 判断不出（网页版多数浏览器拿不到连接类型）：基础 12、最多 24
 * - 还没拿到网络状态（expo-network useNetworkState 初值是空对象，异步才有）：先按移动网络，拿到再放宽
 * 安卓系统的「流量节省程序」expo-network 读不到（要原生接口），按移动网络处理。
 * 网页版的 navigator.connection 只在组件重渲染时读，浏览器里切省流量要等下一次重渲染才生效。
 * 行为变化（相对 2026-11-21）：For You 在移动网络下从 12 格降到 6–12 格；搜索页从参考版的 6 格变成按网络 6–36 格。
 *
 * 滑速：可见最下面一格的名次每秒前进多少格（指数平滑），预取覆盖接下来 LEAD_SECONDS 秒会滑过的格子，夹在 [基础, 最多] 之间；
 * 往回滑这一次的样本记 0（上面的格子刚显示过，在缓存里，不往前多取）。采样来自可见回调，调用方要用 PREFETCH_VIEWABILITY_CONFIG：
 * FlashList 缺省 minimumViewTime 250ms，快速甩动时两次回调之间几乎没有交集，回调稀、测不准。
 */
export type PrefetchBudget = { base: number; max: number };

const WIFI: PrefetchBudget = { base: 12, max: 36 };
const CELLULAR: PrefetchBudget = { base: 6, max: 12 };
const UNKNOWN: PrefetchBudget = { base: 12, max: 24 };
const OFF: PrefetchBudget = { base: 0, max: 0 };

/** 预取用的可见回调配置：露出 1% 就算、不等（见文件头「滑速」） */
export const PREFETCH_VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 1, minimumViewTime: 0 } as const;

/** 预取覆盖接下来几秒会滑过的格子 */
export const LEAD_SECONDS = 2;
/** 滑速指数平滑的新样本权重 */
const VELOCITY_SMOOTHING = 0.5;
/** 两次可见回调隔这么久（秒）就当停下来过，滑速从 0 重算 */
const VELOCITY_IDLE_SECONDS = 1.5;

export type WebConnection = { saveData?: boolean; effectiveType?: string };

/** 网络状态 → 预算。type 是 expo-network NetworkStateType 的值（'WIFI' / 'CELLULAR' / 'ETHERNET' / 'NONE' / 'UNKNOWN' …） */
export function budgetFor(type: string | undefined, isConnected: boolean | undefined, web: WebConnection | null): PrefetchBudget {
  if (isConnected === false || type === 'NONE') return OFF;
  if (web?.saveData) return OFF;
  if (web?.effectiveType === 'slow-2g' || web?.effectiveType === '2g') return OFF;
  if (web?.effectiveType === '3g') return CELLULAR;
  if (type === 'WIFI' || type === 'ETHERNET') return WIFI;
  if (type === 'CELLULAR' || type === undefined) return CELLULAR;
  return UNKNOWN;
}

/** 预算 + 滑速（格 / 秒）→ 这次往后取几格 */
export function lookaheadFor(budget: PrefetchBudget, itemsPerSecond: number): number {
  if (budget.max === 0) return 0;
  const wanted = Math.round(budget.base + Math.max(0, itemsPerSecond) * LEAD_SECONDS);
  return Math.min(budget.max, Math.max(budget.base, wanted));
}

/** 可见项里最大的名次；没有返回 -1 */
export function maxViewableIndex(viewableItems: readonly { index?: number | null }[]): number {
  let max = -1;
  for (const item of viewableItems) if (item.index != null) max = Math.max(max, item.index);
  return max;
}

export type ScrollPace = { index: number; at: number; itemsPerSecond: number };

/**
 * 更新滑速：prev 是上一次（名次、时刻毫秒、滑速），返回这一次的。往回滑记 0；隔太久当停过，从这次重新算。
 */
export function nextPace(prev: ScrollPace | null, index: number, at: number): ScrollPace {
  if (prev == null) return { index, at, itemsPerSecond: 0 };
  const seconds = (at - prev.at) / 1000;
  if (seconds <= 0) return { index: Math.max(index, prev.index), at: prev.at, itemsPerSecond: prev.itemsPerSecond };
  if (seconds > VELOCITY_IDLE_SECONDS) return { index, at, itemsPerSecond: 0 };
  const sample = Math.max(0, (index - prev.index) / seconds);
  return { index, at, itemsPerSecond: prev.itemsPerSecond * (1 - VELOCITY_SMOOTHING) + sample * VELOCITY_SMOOTHING };
}
