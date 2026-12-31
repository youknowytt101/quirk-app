/**
 * 游标分页查询钩子（m2614 useCursorPaginatedQuery，取证见 docs/S4_M2614_NOTES.md）。
 *
 * - 每一页是一个独立的 urql operation：变量 = args.variables 加 meta.pageSize / meta.pageCursor；
 *   翻页只改 cursorValue，useQuery 换成下一页的 operation，结果用 mergeData 并进 accumulatedData。
 * - 每页 requestPolicy = state.pageRequestPolicy ?? args.requestPolicy ?? 'cache-and-network'；fetchMore 换游标时不改策略（走上面这个），
 *   只有 refreshFromNextPage 把 pageRequestPolicy 置 'network-only'（变量变化时清回 undefined）；
 *   retryCurrentPage（游标没变时）/ refresh / revalidate 手动 reexecute 用 network-only。
 * - 翻页锁：fetchMoreInFlight + pendingCursor 两个 ref（原 clearFetchMoreLock 在字节码里是 0 字节空壳，
 *   实际清锁是紧跟它的两句赋值，见 settleInterrupted）。
 * - refreshFromNextPage（For You 用）：下拉刷新不清空重拉第一页，而是按 nextCursor 取下一页、非空就整体替换。
 * - keepDataOnRefresh（本版 2026-12-09，关注 / 话题频道用）：重拉第一页时不先清空，旧内容留在屏幕上（不闪骨架），
 *   第一页回来后整体替换；出错就保留旧内容。refreshFromNextPage 没有下一页游标、退回重拉第一页时同样适用。
 *
 * 符号对照：注释里的 slotN 是原文 `_closure1_slotN`。
 */
import { useScreenFocusEffect } from '@quirk/core/screenFocus';
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useQuery, type OperationContext, type RequestPolicy } from 'urql';

export type PageSettleResult = { status: 'success'; itemCount: number } | { status: 'error' };

export type CursorPaginatedArgs<TVariables> = {
  variables: TVariables;
  pause?: boolean;
  requestPolicy?: RequestPolicy;
  context?: Partial<OperationContext>;
  refetchOnFocus?: boolean;
};

export type CursorPaginatedOptions<TData, TItem> = {
  pageSize: number;
  /** 缺省 = pageSize */
  fetchMorePageSize?: number;
  getItems: (data: TData) => TItem[];
  getNextCursor: (data: TData) => string | null | undefined;
  mergeData: (prev: TData, next: TData) => TData;
  keepPreviousNonEmptyData?: boolean;
  /** 缺省 false */
  preserveDataOnPause?: boolean;
  initialData?: TData | null;
  /** 缺省 false：有 initialData 时挂载不请求 */
  fetchOnMountWithInitialData?: boolean;
  onFetchMoreSettled?: (result: PageSettleResult) => void;
  /** 缺省 false */
  refreshFromNextPage?: boolean;
  /** 缺省 false：重拉第一页的刷新不清空旧数据，回来后整体替换（见文件头） */
  keepDataOnRefresh?: boolean;
  onRefreshSettled?: (result: PageSettleResult) => void;
  getRequestCursor?: (cursor: string) => string | null | undefined;
  onDataReplaced?: () => void;
  onFirstPageError?: () => void;
};

type State<TData> = {
  accumulatedData: TData | null;
  cursorValue: string | null;
  hasResolvedFirstPage: boolean;
  isFetchingMore: boolean;
  previousNonEmptyData: TData | null;
  isRefreshingNextPage?: boolean;
  /** keepDataOnRefresh 的刷新在途：显示旧的累计数据，不显示 useQuery 的中间结果 */
  isRefreshingFirstPage?: boolean;
  pageRequestPolicy?: RequestPolicy;
};

/** 原模块常量 _closure0_slot3：没有数据时的 items（同一个引用，免得每次渲染换新数组） */
const EMPTY: never[] = [];

type Meta = { meta?: unknown };

export function useCursorPaginatedQuery<TData, TItem, TVariables extends Meta = Meta>(
  query: string,
  args: CursorPaginatedArgs<TVariables>,
  options: CursorPaginatedOptions<TData, TItem>,
) {
  const {
    pageSize,
    getItems,
    getNextCursor,
    mergeData,
    keepPreviousNonEmptyData,
    preserveDataOnPause = false,
    initialData,
    fetchOnMountWithInitialData = false,
    onFetchMoreSettled,
    refreshFromNextPage = false,
    keepDataOnRefresh = false,
    onRefreshSettled,
    getRequestCursor,
    onDataReplaced,
    onFirstPageError,
  } = options;
  const fetchMorePageSize = options.fetchMorePageSize === undefined ? pageSize : options.fetchMorePageSize;

  const [state, setState] = useState<State<TData>>({
    accumulatedData: initialData == null ? null : initialData,
    cursorValue: null,
    hasResolvedFirstPage: false,
    isFetchingMore: false,
    previousNonEmptyData: null,
  });
  const { accumulatedData, cursorValue, isFetchingMore: stateIsFetchingMore, previousNonEmptyData } = state;
  // slot16 setter：有 initialData 时按 fetchOnMountWithInitialData 决定挂载是否请求
  const [shouldFetchFirst, setShouldFetchFirst] = useState(initialData == null ? true : fetchOnMountWithInitialData);

  const refreshingRef = useRef(false); // slot17
  const onRefreshSettledRef = useRef(onRefreshSettled); // slot18
  const lastRequestedCursorRef = useRef<string | null>(null); // slot19
  const fetchMoreInFlightRef = useRef(false); // slot20
  const pendingCursorRef = useRef<string | null>(null); // slot21
  const nextCursorRef = useRef<string | null>(null); // slot22
  const canFetchMoreRef = useRef(false); // slot23
  const getItemsRef = useRef(getItems); // slot24
  const getNextCursorRef = useRef(getNextCursor); // slot25
  const mergeDataRef = useRef(mergeData); // slot26
  const onFetchMoreSettledRef = useRef(onFetchMoreSettled); // slot27
  const getRequestCursorRef = useRef(getRequestCursor); // slot28
  const onDataReplacedRef = useRef(onDataReplaced); // slot29
  const onFirstPageErrorRef = useRef(onFirstPageError); // slot30
  useLayoutEffect(() => {
    getItemsRef.current = getItems;
    getNextCursorRef.current = getNextCursor;
    mergeDataRef.current = mergeData;
    onFetchMoreSettledRef.current = onFetchMoreSettled;
    onRefreshSettledRef.current = onRefreshSettled;
    getRequestCursorRef.current = getRequestCursor;
    onDataReplacedRef.current = onDataReplaced;
    onFirstPageErrorRef.current = onFirstPageError;
  }, [getItems, getNextCursor, getRequestCursor, mergeData, onDataReplaced, onFetchMoreSettled, onFirstPageError, onRefreshSettled]);

  // ---- 请求 ----
  const variablesKey = JSON.stringify(args.variables); // slot31
  const pageSizeForRequest = cursorValue === null ? pageSize : fetchMorePageSize; // slot32
  const variables = useMemo(() => {
    const parsed = JSON.parse(variablesKey) as Record<string, unknown>;
    const meta = parsed.meta;
    const baseMeta = typeof meta === 'function' || meta === null || typeof meta !== 'object' ? {} : (meta as object);
    return { ...parsed, meta: { ...baseMeta, pageSize: pageSizeForRequest, pageCursor: cursorValue == null ? undefined : cursorValue } };
  }, [pageSizeForRequest, cursorValue, variablesKey]);
  const requestPolicy: RequestPolicy = state.pageRequestPolicy ?? args.requestPolicy ?? 'cache-and-network'; // slot33

  const [result, reexecuteQuery] = useQuery<TData>({
    query,
    variables,
    pause: args.pause || (!shouldFetchFirst && cursorValue === null),
    requestPolicy,
    context: args.context,
  });
  const { data, fetching, stale, error } = result; // slot35–38
  const reexecuteRef = useRef(reexecuteQuery); // slot39
  useLayoutEffect(() => {
    reexecuteRef.current = reexecuteQuery;
  }, [reexecuteQuery]);
  const cursorValueRef = useRef<string | null>(null); // slot40
  useLayoutEffect(() => {
    cursorValueRef.current = cursorValue;
  }, [cursorValue]);

  /** slot42：请求被打断（暂停 / 结束但没结果）时清翻页锁，暂停中的刷新算失败 */
  const settleInterrupted = useEffectEvent(() => {
    // 原 clearFetchMoreLock（空壳）
    fetchMoreInFlightRef.current = false;
    pendingCursorRef.current = null;
    if (args.pause && refreshingRef.current) {
      refreshingRef.current = false;
      setState((s) => ({ ...s, isRefreshingNextPage: false, isRefreshingFirstPage: false, isFetchingMore: false }));
      onRefreshSettledRef.current?.({ status: 'error' });
    }
  });

  // ---- 结果处理（deps [data, error, fetching, pause, stale]）----
  useEffect(() => {
    const wasFetchMore = fetchMoreInFlightRef.current;
    const isRefreshing = refreshingRef.current;
    const settle = isRefreshing ? onRefreshSettledRef.current : wasFetchMore ? onFetchMoreSettledRef.current : undefined;
    if (isRefreshing && (fetching || stale || args.pause)) return;
    if (!data) {
      if (fetching) return;
      setState((s) =>
        s.isFetchingMore || s.isRefreshingFirstPage ? { ...s, isFetchingMore: false, isRefreshingNextPage: false, isRefreshingFirstPage: false } : s,
      );
      if (isRefreshing && error != null) {
        refreshingRef.current = false;
        settleInterrupted();
      }
      if (error != null) {
        if (settle != null) settle({ status: 'error' });
        else if (lastRequestedCursorRef.current === null) onFirstPageErrorRef.current?.();
      }
      return;
    }
    if (wasFetchMore && fetching) return;
    const items = getItemsRef.current(data);
    const shouldReplace = (lastRequestedCursorRef.current === null && !wasFetchMore) || (isRefreshing && items.length > 0);
    const resolvedNow = shouldReplace && !fetching && !stale && error == null;
    fetchMoreInFlightRef.current = false;
    refreshingRef.current = false;
    pendingCursorRef.current = null;
    if (shouldReplace) onDataReplacedRef.current?.();
    setState((s) => {
      const base = s.accumulatedData == null ? data : s.accumulatedData;
      const nextAccumulated = shouldReplace ? data : wasFetchMore && s.accumulatedData ? mergeDataRef.current(s.accumulatedData, data) : base;
      return {
        ...s,
        accumulatedData: nextAccumulated,
        hasResolvedFirstPage: s.hasResolvedFirstPage || resolvedNow,
        isFetchingMore: false,
        isRefreshingNextPage: false,
        isRefreshingFirstPage: false,
        previousNonEmptyData: items.length > 0 ? data : s.previousNonEmptyData,
      };
    });
    settle?.({ status: 'success', itemCount: items.length });
    // 参考版 deps 只有这五个，其余经 ref 读
  }, [data, error, fetching, args.pause, stale]);

  // ---- 派生值 ----
  const accumulatedItems = useMemo(() => (accumulatedData != null ? getItemsRef.current(accumulatedData) : EMPTY), [accumulatedData]);
  // 第一页（cursorValue 为 null）直接显示 useQuery 的 data（可能来自缓存）；翻过页显示累计数据，
  // keepPreviousNonEmptyData 时累计数据为空就退回上一份非空数据
  let displayData: TData | null | undefined;
  if (!cursorValue && data && !state.isRefreshingFirstPage) {
    displayData = data;
  } else {
    displayData = accumulatedData;
    if (keepPreviousNonEmptyData && accumulatedData && accumulatedItems.length === 0) displayData = previousNonEmptyData;
  }
  const displaySource = displayData ?? null; // slot43
  const items = useMemo(() => (displaySource != null ? getItemsRef.current(displaySource) : (EMPTY as TItem[])), [displaySource]);

  // slot44：下一页游标按累计数据算
  const nextCursor = accumulatedData ? (getNextCursorRef.current(accumulatedData) ?? null) : null;
  const hasNextPage = Boolean(nextCursor);
  const isLoadingInitial = !cursorValue && fetching && !accumulatedData;
  const isFetchingMore = Boolean(
    cursorValue && !state.isRefreshingNextPage && args.pause !== true && error == null && (fetching || stale) && stateIsFetchingMore,
  );
  const canFetchMore = hasNextPage && !fetching && !args.pause; // slot45
  useLayoutEffect(() => {
    nextCursorRef.current = nextCursor;
    canFetchMoreRef.current = canFetchMore;
  }, [canFetchMore, nextCursor]);

  // 有在途翻页时，请求结束（或暂停）却没进结果分支，就当被打断
  useEffect(() => {
    if (!fetchMoreInFlightRef.current && pendingCursorRef.current === null) return;
    if (refreshingRef.current && stale && !args.pause) return;
    if (args.pause || !fetching) settleInterrupted();
  }, [fetching, args.pause, stale]);

  // ---- 动作 ----
  const fetchMore = useCallback((): boolean => {
    const cursor = nextCursorRef.current;
    if (!cursor || !canFetchMoreRef.current) return false;
    if (fetchMoreInFlightRef.current) return false;
    if (pendingCursorRef.current === cursor) return false;
    pendingCursorRef.current = cursor;
    canFetchMoreRef.current = false;
    lastRequestedCursorRef.current = cursor;
    fetchMoreInFlightRef.current = true;
    const requestCursor = getRequestCursorRef.current?.(cursor) ?? cursor;
    setState((s) => ({ ...s, cursorValue: requestCursor, isFetchingMore: true }));
    return true;
  }, []);

  /** 重取当前页：游标取 nextCursor，没有就用上一次请求的游标 */
  const retryCurrentPage = useCallback((): boolean => {
    const cursor = nextCursorRef.current == null ? lastRequestedCursorRef.current : nextCursorRef.current;
    if (!cursor) return false;
    if (fetchMoreInFlightRef.current) return false;
    if (pendingCursorRef.current !== null) return false;
    pendingCursorRef.current = cursor;
    canFetchMoreRef.current = false;
    fetchMoreInFlightRef.current = true;
    lastRequestedCursorRef.current = cursor;
    const requestCursor = getRequestCursorRef.current?.(cursor) ?? cursor;
    const current = cursorValueRef.current;
    setState((s) => ({ ...s, cursorValue: requestCursor, isFetchingMore: true }));
    // 游标没变 operation 不会换，要手动重发
    if (requestCursor === current) reexecuteRef.current({ requestPolicy: 'network-only' });
    return true;
  }, []);

  const [refreshIndicator, setRefreshIndicator] = useState(false); // slot46
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null); // slot47
  const focusSeenRef = useRef(false); // slot48

  const refresh = useCallback(() => {
    if (refreshingRef.current) return;
    const cursor = refreshFromNextPage ? nextCursorRef.current : null;
    if (!cursor && keepDataOnRefresh) {
      // 不清空：旧内容留着，第一页（network-only）回来后在结果处理里整体替换
      lastRequestedCursorRef.current = null;
      fetchMoreInFlightRef.current = false;
      pendingCursorRef.current = null;
      refreshingRef.current = true;
      setState((s) => ({ ...s, cursorValue: null, isFetchingMore: false, isRefreshingFirstPage: true, pageRequestPolicy: 'network-only' }));
      setShouldFetchFirst(true);
      // 已经在第一页：operation 不变，要手动重发；不在第一页时换游标就会按 network-only 发新请求
      if (cursorValueRef.current === null) reexecuteRef.current({ requestPolicy: 'network-only' });
      return;
    }
    if (!cursor) {
      lastRequestedCursorRef.current = null;
      fetchMoreInFlightRef.current = false;
      pendingCursorRef.current = null;
      setState((s) => ({ ...s, accumulatedData: null, cursorValue: null, isFetchingMore: false }));
      setShouldFetchFirst(true);
      setRefreshIndicator(true);
      reexecuteRef.current({ requestPolicy: 'network-only' });
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => setRefreshIndicator(false), 1000);
      return;
    }
    // refreshFromNextPage：取下一页当刷新，结果非空时整体替换（见结果处理的 shouldReplace）
    const requestCursor = getRequestCursorRef.current?.(cursor) ?? cursor;
    lastRequestedCursorRef.current = cursor;
    pendingCursorRef.current = cursor;
    fetchMoreInFlightRef.current = true;
    refreshingRef.current = true;
    canFetchMoreRef.current = false;
    setState((s) => ({ ...s, cursorValue: requestCursor, isFetchingMore: true, isRefreshingNextPage: true, pageRequestPolicy: 'network-only' }));
    if (requestCursor === cursorValueRef.current && requestPolicy === 'network-only') {
      reexecuteRef.current({ requestPolicy: 'network-only' });
    }
  }, [requestPolicy, refreshFromNextPage, keepDataOnRefresh]);

  /** slot49：在第一页、没有在途翻页时后台重拉第一页 */
  const revalidate = useCallback(() => {
    if (fetchMoreInFlightRef.current) return;
    if (pendingCursorRef.current !== null) return;
    if (cursorValue !== null) return;
    lastRequestedCursorRef.current = null;
    fetchMoreInFlightRef.current = false;
    pendingCursorRef.current = null;
    reexecuteQuery({ requestPolicy: 'network-only' });
  }, [cursorValue, reexecuteQuery]);

  useEffect(
    () => () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    },
    [],
  );

  // slot50：有 initialData 且 fetchOnMountWithInitialData 时，pause 从真变假补发第一页
  const prevPauseRef = useRef(Boolean(args.pause));
  useEffect(() => {
    const pause = Boolean(args.pause);
    if (prevPauseRef.current && !pause && initialData != null && fetchOnMountWithInitialData) setShouldFetchFirst(true);
    prevPauseRef.current = pause;
  }, [fetchOnMountWithInitialData, initialData, args.pause]);

  // refetchOnFocus：第一次 focus 只记标记，之后每次 focus 后台 revalidate
  useScreenFocusEffect(
    useCallback(() => {
      if (!args.refetchOnFocus || args.pause) return;
      if (!focusSeenRef.current) {
        focusSeenRef.current = true;
        return;
      }
      revalidate();
    }, [args.pause, args.refetchOnFocus, revalidate]),
  );

  // slot51：变量变了（且不是「暂停中保留数据」）就清掉全部 ref、重置分页状态
  const prevVariablesKeyRef = useRef(variablesKey);
  useLayoutEffect(() => {
    const keepOnPause = args.pause ? preserveDataOnPause : false;
    if (prevVariablesKeyRef.current !== variablesKey && !keepOnPause) {
      lastRequestedCursorRef.current = null;
      refreshingRef.current = false;
      fetchMoreInFlightRef.current = false;
      pendingCursorRef.current = null;
      setState((s) => ({
        ...s,
        accumulatedData: null,
        cursorValue: null,
        hasResolvedFirstPage: false,
        isFetchingMore: false,
        isRefreshingNextPage: false,
        isRefreshingFirstPage: false,
        pageRequestPolicy: undefined,
      }));
    }
    prevVariablesKeyRef.current = variablesKey;
  }, [args.pause, preserveDataOnPause, variablesKey]);

  return {
    items,
    data: displaySource,
    fetching,
    stale,
    error,
    isLoadingInitial,
    isFetchingMore,
    isPullingToRefresh: refreshIndicator || Boolean(state.isRefreshingNextPage) || Boolean(state.isRefreshingFirstPage),
    hasResolvedFirstPage: state.hasResolvedFirstPage,
    hasNextPage,
    canFetchMore,
    fetchMore,
    retryCurrentPage,
    refresh,
    revalidate,
  };
}
