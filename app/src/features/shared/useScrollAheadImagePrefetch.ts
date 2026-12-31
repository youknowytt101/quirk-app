/**
 * 随滚动往前预取（m3237 useScrollAheadImagePrefetch）。
 *
 * 参考版：返回 onViewableItemsChanged；可见最大 index 为 i 时，起点 = (floor(i / limit) + 1) × limit（m3238），
 * 再交给 useImagePrefetch 取 [起点, 起点 + limit)；发新一段先 abort 上一段；resetKey 变了起点归 0。
 * 缺省 enabled true、limit 6、defer true（requestIdleCallback）。回调是 useCallback([limit, resetKey])。
 *
 * 【本版 2026-12-12 改成滑动窗口 + 按网络和滑速定格数】（规则和数值见 scrollAheadPrefetch.ts）：
 * - 每次可见回调：从可见最下面一格往后取 lookaheadFor(网络预算, 滑速) 格，已经发过的（按缓存键）不再发，只发新的
 * - 窗口前进不 abort 已发出的预取（参考版分段推进会把刚发出、还没下完的那段取消，快速甩动时等于白发）；
 *   只在离开页面（blur）、卸载、enabled 关掉、resetKey 变了时 abort 全部
 * - 第一次可见回调之前不预取（原 waitForViewable，现在所有调用方都这样）：首屏格子自己会加载，
 *   预取和格子是两个请求，磁盘里还没有时会各下一遍
 * - enabled 从关到开（For You 首屏闸门放开）、网络预算变了、列表数据变了（换了一份、加载了下一页）时，按最近一次可见范围补发；
 *   resetKey 变了只清滑速和「发过」、保留最近的可见名次：新列表停在原处时 FlashList 按名次比较、不会再回调可见变化
 * - 预取失败（不是被 abort 的）把这批从「发过」里去掉，之后还会再发（断网又恢复时）
 * - 调用方给列表配 PREFETCH_VIEWABILITY_CONFIG（不等 250ms，滑速才测得准）；getUri 用 tiles/tileImage tilePrefetchGetter
 *   （跳过正挂着的格子）
 * 返回的回调引用保持不变（经 ref 读参数，本版专有；参考版是 useCallback([limit, resetKey])，行为相同）：
 * FlatList 不允许运行中换 onViewableItemsChanged。
 */
import { NavigationContext } from '@react-navigation/native';
import { use, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { ViewToken } from '@shopify/flash-list';

import { scheduleIdle } from '../../utils/idleCallback';
import { usePrefetchBudget } from './prefetchBudget';
import { lookaheadFor, maxViewableIndex, nextPace, type ScrollPace } from './scrollAheadPrefetch';
import type { ImagePrefetchFn, KeyedPrefetchUri } from './useImagePrefetch';

/** 记「发过」的缓存键上限，超了清空（最多重发一遍，磁盘已有的很快返回） */
const REQUESTED_LIMIT = 2000;

type Options<T> = {
  enabled?: boolean;
  /** 变了（搜索词 / 筛选换了）就当新列表：abort 在途、滑速和「发过」清零 */
  resetKey?: unknown;
  getUri: (item: T) => string | KeyedPrefetchUri | null | undefined;
  prefetch: ImagePrefetchFn;
  /** 等主线程空闲再发（requestIdleCallback），缺省 true（参考版） */
  defer?: boolean;
  /** 格数再乘多少（缺省 1，预算按两列网格定的）；一屏只有一两条的单列时间线传小一些 */
  lookaheadScale?: number;
};

const toKeyedUri = (value: string | KeyedPrefetchUri | null | undefined): KeyedPrefetchUri | null => {
  if (typeof value === 'string') return value.length > 0 ? { uri: value } : null;
  return value != null && typeof value.uri === 'string' && value.uri.length > 0 ? value : null;
};

export function useScrollAheadImagePrefetch<T>(items: readonly T[], options: Options<T>) {
  const { enabled = true, resetKey, getUri, prefetch, defer = true, lookaheadScale = 1 } = options;
  const navigation = use(NavigationContext);
  const budget = usePrefetchBudget();

  const params = useRef({ items, getUri, prefetch, defer, enabled, budget, lookaheadScale });
  useLayoutEffect(() => {
    params.current = { items, getUri, prefetch, defer, enabled, budget, lookaheadScale };
  });
  const focusedRef = useRef(true);
  const paceRef = useRef<ScrollPace | null>(null);
  const requestedRef = useRef(new Set<string>());
  const controllersRef = useRef(new Set<AbortController>());

  const abortAll = useCallback(() => {
    for (const controller of controllersRef.current) controller.abort();
    controllersRef.current.clear();
    requestedRef.current.clear();
  }, []);

  /** 按最近一次可见范围，把窗口里还没发过的发出去 */
  const run = useCallback(() => {
    const { items: list, getUri: toUri, prefetch: send, defer: idle, enabled: on, budget: b, lookaheadScale: scale } = params.current;
    const pace = paceRef.current;
    if (!on || !focusedRef.current || pace == null) return;
    const count = Math.ceil(lookaheadFor(b, pace.itemsPerSecond) * scale);
    if (count === 0) return;
    const requested = requestedRef.current;
    if (requested.size >= REQUESTED_LIMIT) requested.clear();
    const sources: KeyedPrefetchUri[] = [];
    const end = Math.min(list.length, pace.index + 1 + count);
    for (let i = pace.index + 1; i < end; i++) {
      const source = toKeyedUri(toUri(list[i] as T));
      if (source == null) continue;
      const key = source.cacheKey ?? source.uri;
      if (requested.has(key)) continue;
      requested.add(key);
      sources.push({ uri: source.uri, cacheKey: source.cacheKey });
    }
    if (sources.length === 0) return;
    const controller = new AbortController();
    controllersRef.current.add(controller);
    const fire = () => {
      if (controller.signal.aborted) return;
      Promise.resolve(send(sources, { signal: controller.signal }))
        .catch(() => false)
        .then((ok) => {
          // 失败（不是被 abort）的这批之后还能再发
          if (ok === false && !controller.signal.aborted) for (const source of sources) requested.delete(source.cacheKey ?? source.uri);
        })
        .finally(() => controllersRef.current.delete(controller));
    };
    if (!idle) fire();
    // 网页版 Safari 没有 requestIdleCallback，scheduleIdle 退回下一轮事件循环
    else scheduleIdle(fire);
  }, []);

  // 跟踪 focus / blur（没有导航上下文当作一直 focus）
  useEffect(() => {
    if (navigation == null) return () => abortAll();
    focusedRef.current = navigation.isFocused?.() ?? true;
    const offFocus = navigation.addListener?.('focus', () => {
      focusedRef.current = true;
      run();
    });
    const offBlur = navigation.addListener?.('blur', () => {
      focusedRef.current = false;
      abortAll();
    });
    return () => {
      offFocus?.();
      offBlur?.();
      abortAll();
    };
  }, [navigation, abortAll, run]);

  // 换了列表：滑速和「发过」清零，保留最近的可见名次（新列表多半还停在原处）
  useEffect(() => {
    const pace = paceRef.current;
    paceRef.current = pace == null ? null : { index: pace.index, at: performance.now(), itemsPerSecond: 0 };
    abortAll();
  }, [resetKey, abortAll]);

  // 数据变了（新的一份、下一页到了）：按最近的可见范围补发（发过的会跳过）
  useEffect(() => {
    run();
  }, [items, run]);

  // 开关 / 网络预算变了：关了就停，开着就按最近的可见范围补发
  useEffect(() => {
    if (!enabled) abortAll();
    else run();
  }, [enabled, budget.base, budget.max, abortAll, run]);

  return useCallback(
    (info: { viewableItems: ViewToken<unknown>[] }) => {
      const index = maxViewableIndex(info.viewableItems);
      if (index < 0) return;
      paceRef.current = nextPace(paceRef.current, index, performance.now());
      run();
    },
    [run],
  );
}
