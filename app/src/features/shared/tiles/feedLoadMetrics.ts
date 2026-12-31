/**
 * 瀑布流加载指标采集（2026-12-12，【本版新增】参考版无对应模块；挂在 m2325 网格格子 MasonryTile 和 m3455 For You 上）。
 * 格子和 For You 往这里记，攒够一批或 App 切后台时汇总成一份，经 @quirk/data/queries/feedLoadQueries 的 reportFeedLoad
 * 报给服务端（server/src/modules/analytics/feedLoad.ts，后台 /admin/stats 看）。
 *
 * 记什么：
 * - 出图：按 expo-image onLoad 的 cacheType 分内存 / 磁盘 / 网络三类计数；网络的记耗时（格子渲染到出图，含排队，
 *   所以能看出加载优先级的效果）。网页版 expo-image 的 cacheType 固定 'none'，全算网络（后台网页版不显示命中率）。
 *   失败和出图一样，每个格子显示的每个元素只记第一次。
 * - 首图时间：For You 第一次挂载到 For You 第一张格子出图，一个进程只记一次。
 *   首图出来之前 App 切后台、或 For You 第一页出错，这一次作废（后台时间和没有格子的情况不该算进去）。
 * - 空白格子：For You 里进入视口（露出 1%）时还没出过图的有图格子（文字 / 无图链接卡不画图，不算）。
 *   首屏由首图时间衡量，不算空白：每份列表（第一张元素 id 不同算一份）从用户第一次拖动起才统计。
 * - 失败次数。
 *
 * 只存计数和直方图，不带元素 id。开发包（__DEV__）只打日志不上报：开发包连线上后端，模拟器数据会混进安卓统计。
 *
 * 已知小偏差：列表复用格子时，旧元素的出图事件若恰好在换元素之后才送到，会被记到新元素上；
 * AppImage 的 recyclingKey 换源时会取消旧请求，窗口很小，不额外按 URL 核对。
 */
import { AppState, Platform } from 'react-native';

import type { FeedLoadReport } from '@quirk/data/models/interactions';
import { reportFeedLoad } from '@quirk/data/queries/feedLoadQueries';

/** 桶上界（毫秒，不含），最后一桶是 ≥ 8000。和服务端 FEED_LOAD_BUCKET_BOUNDS_MS 同一套，改了两边一起改 */
export const FEED_LOAD_BUCKET_BOUNDS_MS = [100, 250, 500, 1000, 2000, 4000, 8000] as const;
const BUCKETS = FEED_LOAD_BUCKET_BOUNDS_MS.length + 1;
/** 攒够多少个事件（出图 + 失败 + 进入视口）就发一份；远低于服务端单项上限 1 万 */
const FLUSH_AFTER_EVENTS = 300;
/** 记「出过图」的元素 id 上限，超了清空重来（只影响空白格子判断，清空后少数格子会被多算成空白） */
const LOADED_IDS_LIMIT = 3000;

export type TileCacheType = 'none' | 'disk' | 'memory';

/** 毫秒落在哪个桶 */
export function feedLoadBucket(ms: number): number {
  const i = FEED_LOAD_BUCKET_BOUNDS_MS.findIndex((bound) => ms < bound);
  return i === -1 ? FEED_LOAD_BUCKET_BOUNDS_MS.length : i;
}

/** 计时用单调时钟 */
export const feedLoadNow = () => performance.now();

type Counts = Omit<FeedLoadReport, 'platform'>;
const emptyCounts = (): Counts => ({
  memoryLoads: 0,
  diskLoads: 0,
  networkLoads: 0,
  errors: 0,
  networkMsHist: Array<number>(BUCKETS).fill(0),
  firstImageMsHist: Array<number>(BUCKETS).fill(0),
  viewable: 0,
  blankViewable: 0,
});

let pending = emptyCounts();
let pendingEvents = 0;
const loadedIds = new Set<string>();
let forYouMountedAt: number | null = null;
let firstImageDone = false;
/** 用户拖动过的那份列表（第一张元素 id）；只有当前列表等于它时才统计空白格子 */
let draggedListKey: string | null = null;
let appStateHooked = false;

function hookAppState() {
  if (appStateHooked) return;
  appStateHooked = true;
  AppState.addEventListener('change', (state) => {
    if (state === 'active') return;
    abandonFirstImage();
    flushFeedLoadMetrics();
  });
}

function countEvents(n: number) {
  pendingEvents += n;
  if (pendingEvents >= FLUSH_AFTER_EVENTS) flushFeedLoadMetrics();
}

/** For You 挂载（首图计时起点；一个进程只取第一次） */
export function markForYouMounted() {
  if (firstImageDone || forYouMountedAt != null) return;
  forYouMountedAt = feedLoadNow();
  hookAppState();
}

/** 这一次的首图不记了（切后台、For You 第一页出错） */
export function abandonFirstImage() {
  if (firstImageDone) return;
  firstImageDone = true;
  forYouMountedAt = null;
}

/** 格子出图；startedAt 是格子开始显示这个元素的时刻（feedLoadNow）；forYou：是不是 For You 的格子 */
export function recordTileLoad(elementId: string, cacheType: TileCacheType, startedAt: number, forYou: boolean) {
  const now = feedLoadNow();
  if (loadedIds.size >= LOADED_IDS_LIMIT) loadedIds.clear();
  loadedIds.add(elementId);
  if (cacheType === 'memory') pending.memoryLoads += 1;
  else if (cacheType === 'disk') pending.diskLoads += 1;
  else {
    pending.networkLoads += 1;
    pending.networkMsHist[feedLoadBucket(now - startedAt)] += 1;
  }
  if (forYou && !firstImageDone && forYouMountedAt != null) {
    firstImageDone = true;
    pending.firstImageMsHist[feedLoadBucket(now - forYouMountedAt)] += 1;
    forYouMountedAt = null;
  }
  hookAppState();
  countEvents(1);
}

/** 格子出图失败 */
export function recordTileError() {
  pending.errors += 1;
  hookAppState();
  countEvents(1);
}

/** 用户开始拖动 For You（listKey：当前列表第一张元素 id）；之后进入视口的格子才统计空白 */
export function markForYouDragged(listKey: string | null) {
  draggedListKey = listKey;
}

/** For You 里新进入视口的有图格子；当前列表还没被拖动过（首屏）就不算 */
export function recordTilesViewable(elementIds: readonly string[], listKey: string | null) {
  if (elementIds.length === 0 || listKey == null || listKey !== draggedListKey) return;
  pending.viewable += elementIds.length;
  for (const id of elementIds) if (!loadedIds.has(id)) pending.blankViewable += 1;
  hookAppState();
  countEvents(elementIds.length);
}

/** 把攒着的发出去（没东西就不发）；失败丢掉，不重试 */
export function flushFeedLoadMetrics() {
  const counts = pending;
  pending = emptyCounts();
  pendingEvents = 0;
  const total =
    counts.memoryLoads + counts.diskLoads + counts.networkLoads + counts.errors + counts.viewable + counts.firstImageMsHist.reduce((s, n) => s + n, 0);
  if (total === 0) return;
  const report: FeedLoadReport = { platform: Platform.OS, ...counts };
  if (__DEV__) {
    console.log('[feedLoad]', JSON.stringify(report));
    return;
  }
  reportFeedLoad(report).catch(() => {});
}
