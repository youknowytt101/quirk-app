/**
 * For You 推荐流（m2758 useForYouFeed）：ForYouDetailed 经 useCursorPaginatedQuery（m2614）。
 *
 * - 第一页 24、之后每页 40（m617）；mergeData = createEmptyPagePreservingListMerger('forYou')（m2615）；
 *   refreshFromNextPage：下拉刷新取下一页、非空才替换。
 * - 空页「补货」：m2761 状态机（forYouRecharge.ts），waiting 时按退避间隔重取当前页（恢复请求）。
 * - 出错：翻页第一次失败、刷新失败、第一页失败，都先过一次 ensureForYouFeedReady（m2760）再自动重试；
 *   第一页 / 刷新这条每轮只自动重试一次（firstErrorGateRef），翻页这条只在非恢复请求的第一次失败时重试。
 * - App 回前台（AppState active）：补货中就 revive，空闲但上次翻页失败过就重取当前页。
 * - F6（S6）持久化（m1734 / m2759）：有用户且不 ignorePersistedFeed 时 initialData = readCachedForYouData(userId)，
 *   forYou.items 数 ≥ minimumInitialDataItems（缺省 0）才用；挂载仍请求（fetchOnMountWithInitialData true）。
 *   不在请求、不在下拉、有条目、有 data 时每次挂载写一次：saveFeedImageUrls（前 4 张图 URL）+ saveCachedForYouData；
 *   下拉刷新先 clearCachedForYouData 并允许再写。
 *
 * 本版没做的，参考版有：
 * - viewportAck（m3455 useForYouViewportAck）的 getRequestCursor / onDataReplaced，参数留着，页面还没传；
 * - 补货的 websocket 通知（UserForYouFeedRecharged）和 subscribeToWebsocketReconnect / useRunOnReconnect：
 *   本版没有 websocket 与网络恢复通知；
 * getForYouFeedElement 挂 recommendationContext.slateId：本版服务端直接放在 element.slateId 上（FeedElementTile 片段选了），
 * mapElementTile 带进 FeedElement，曝光 / 看图页上报用。
 */
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import { AppState } from 'react-native';
import type { RequestPolicy } from 'urql';

import { FOR_YOU_FEED_INITIAL_PAGE_SIZE, FOR_YOU_FEED_PAGE_SIZE } from '@quirk/data/models/pageSizes';
import {
  FOR_YOU_DOCUMENT,
  ensureForYouFeedReady,
  getForYouItems as getItems,
  getForYouNextCursor as getNextCursor,
  mapElementTile,
  mergeForYouData as mergeData,
  type ElementTileDto,
  type ForYouDetailedData,
} from '@quirk/data/queries/forYouPage';
import { useCursorPaginatedQuery, type PageSettleResult } from '@quirk/data/queries/useCursorPaginatedQuery';
import { clearCachedForYouData, readCachedForYouData, saveCachedForYouData } from '@quirk/data/state/feedDataCache';
import { FEED_IMAGE_PREWARM_LIMIT, saveFeedImageUrls } from '../../state/feedImageUrlCache';
import { tilePrefetchSource } from '../shared/tiles/tileImage';
import { useViewerId } from '@quirk/data/state/session';
import { forYouRechargeReducer, getForYouRechargePollDelayMs, INITIAL_FOR_YOU_RECHARGE_STATE } from './forYouRecharge';

type Options = {
  userId?: string;
  pageSize?: number;
  fetchMorePageSize?: number;
  /** 缺省 true */
  enabled?: boolean;
  /** 缺省 true */
  isActive?: boolean;
  /** 缺省 false：为真时不读持久化 feed、第一页 network-only，且首屏解析前不显示内容（m3455 传 isReturnReload） */
  ignorePersistedFeed?: boolean;
  /** 缺省 0：持久化 feed 至少这么多条才当 initialData */
  minimumInitialDataItems?: number;
  /** 变化时（非首次）后台 revalidate */
  refreshToken?: number | string | null;
  requestPolicy?: RequestPolicy;
  viewportAck?: { getRequestCursor?: (cursor: string) => string | null | undefined; reset?: () => void } | null;
  /** 缺省 true：第一页写进首页冷启动用的持久化缓存。画布传 false，不然首页下次启动拿到的是画布的 120 条 */
  persist?: boolean;
};

/** 原 _closure0_slot10 */
const EMPTY: never[] = [];

export function useForYouFeed(options: Options = {}) {
  const sessionUserId = useViewerId();
  const {
    pageSize = FOR_YOU_FEED_INITIAL_PAGE_SIZE,
    enabled = true,
    isActive = true,
    ignorePersistedFeed = false,
    minimumInitialDataItems = 0,
    refreshToken,
    viewportAck,
    persist = true,
  } = options;
  const fetchMorePageSize = options.fetchMorePageSize ?? options.pageSize ?? FOR_YOU_FEED_PAGE_SIZE;
  const requestPolicy = ignorePersistedFeed ? 'network-only' : options.requestPolicy;
  const userId = options.userId ?? sessionUserId;
  const hasUserId = userId != null && userId !== ''; // slot4
  const hasAuthUser = sessionUserId != null && sessionUserId !== ''; // slot5
  const isEnabled = enabled && hasUserId; // slot6

  const [recharge, dispatch] = useReducer(forYouRechargeReducer, INITIAL_FOR_YOU_RECHARGE_STATE); // slot7 / slot8
  const recoveryRequestRef = useRef(false); // slot9：当前在途请求是不是补货轮询发起的
  const failedOutsideRecoveryRef = useRef(false); // slot10：上一次非恢复请求失败了
  const readyGenerationRef = useRef(0); // slot11
  const firstErrorGateRef = useRef(true); // slot12

  /** t8：就绪检查通过、且期间没有刷新换代，才执行 callback */
  const runWhenFeedReady = useCallback(
    (callback: () => void) => {
      if (!hasUserId) return;
      const generation = readyGenerationRef.current;
      ensureForYouFeedReady(() => {})
        .then((result) => {
          if (result.status === 'ready' && generation === readyGenerationRef.current) callback();
        })
        // 参考版没接 catch；这里吞掉，免得 dev 下出未处理 rejection 提示
        .catch(() => {});
    },
    [hasUserId],
  );

  /** t9：每轮只放行一次 */
  const runOnceWhenFeedReady = useCallback(
    (callback: () => void) => {
      if (!firstErrorGateRef.current) return;
      firstErrorGateRef.current = false;
      runWhenFeedReady(callback);
    },
    [runWhenFeedReady],
  );

  /** t10：把一页的结果记进补货状态机 */
  const recordRechargeOutcome = useCallback((result: PageSettleResult) => {
    const wasRecovery = recoveryRequestRef.current;
    recoveryRequestRef.current = false;
    if (result.status !== 'error') {
      failedOutsideRecoveryRef.current = false;
      dispatch(result.itemCount !== 0 ? { type: 'content-page' } : { type: 'empty-page', isRecoveryRequest: wasRecovery });
      return;
    }
    failedOutsideRecoveryRef.current = !wasRecovery;
    dispatch({ type: 'request-failed', isRecoveryRequest: wasRecovery });
  }, []);

  const variables = useMemo(() => ({ userId: userId ?? '', meta: { pageSize } }), [userId, pageSize]);
  // F6：持久化的上次首屏（m1734 readCachedForYouData）
  const initialData = useMemo(() => {
    const cached = hasUserId && !ignorePersistedFeed ? readCachedForYouData<ForYouDetailedData>(userId) : null;
    return (cached?.forYou?.items.length ?? 0) >= minimumInitialDataItems ? cached : null;
  }, [hasUserId, ignorePersistedFeed, userId, minimumInitialDataItems]);
  // 回调里要用分页钩子自己的动作，经 ref 转一道（参考版是同一闭包里后赋值的变量）
  const actionsRef = useRef<{ fetchMore: () => boolean; refresh: () => void; retryCurrentPage: () => boolean; revalidate: () => void } | null>(null);

  const query = useCursorPaginatedQuery<ForYouDetailedData, ElementTileDto>(
    FOR_YOU_DOCUMENT,
    { variables, pause: !isEnabled || !hasAuthUser, requestPolicy },
    {
      pageSize,
      fetchMorePageSize,
      getItems,
      getNextCursor,
      mergeData,
      initialData,
      fetchOnMountWithInitialData: true,
      onFetchMoreSettled: (result) => {
        const shouldRetry = result.status === 'error' && !recoveryRequestRef.current && !failedOutsideRecoveryRef.current;
        recordRechargeOutcome(result);
        if (shouldRetry) runWhenFeedReady(() => actionsRef.current?.retryCurrentPage());
      },
      refreshFromNextPage: true,
      onRefreshSettled: (result) => {
        if (result.status !== 'error') dispatch({ type: 'reset' });
        recordRechargeOutcome(result);
        if (result.status === 'error') runOnceWhenFeedReady(() => actionsRef.current?.refresh());
      },
      onFirstPageError: () => runOnceWhenFeedReady(() => actionsRef.current?.revalidate()),
      getRequestCursor: viewportAck?.getRequestCursor,
      onDataReplaced: viewportAck?.reset,
    },
  );
  const { fetchMore, refresh: refreshQuery, retryCurrentPage, revalidate } = query;
  actionsRef.current = { fetchMore, refresh: refreshQuery, retryCurrentPage, revalidate };

  /** t20：恢复请求（补货轮询 / 回前台） */
  const recoveryRetry = useCallback(() => {
    const started = retryCurrentPage();
    if (started) recoveryRequestRef.current = true;
    return started;
  }, [retryCurrentPage]);

  /** t21：given-up 后重新进 waiting 并立即重取 */
  const revive = useCallback(() => {
    dispatch({ type: 'revive' });
    recoveryRetry();
  }, [recoveryRetry]);

  const pollRetry = useEffectEvent(() => recoveryRetry()); // slot25

  const suppressContent = ignorePersistedFeed && !query.hasResolvedFirstPage; // slot26
  const suppressRef = useRef(suppressContent); // slot27
  const rechargeStatusRef = useRef(recharge.status); // slot28
  const dataNextCursorRef = useRef<string | null>(null); // slot29
  const givenUpCursorRef = useRef<string | null>(null); // slot30
  const dataNextCursor = query.data?.forYou?.meta?.nextPageCursor ?? null; // slot31
  useLayoutEffect(() => {
    suppressRef.current = suppressContent;
    rechargeStatusRef.current = recharge.status;
    dataNextCursorRef.current = dataNextCursor;
    if (recharge.status !== 'given-up') givenUpCursorRef.current = null;
  }, [suppressContent, dataNextCursor, recharge.status]);

  // t26 / t27：回前台
  const onAppActive = useEffectEvent(() => {
    if (recharge.status === 'idle') {
      if (failedOutsideRecoveryRef.current) recoveryRetry();
      return;
    }
    revive();
  });
  useEffect(() => {
    if (!isEnabled || !hasAuthUser || !isActive) return;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') onAppActive();
    });
    return () => subscription.remove();
  }, [hasAuthUser, isActive, isEnabled]);

  // t31：补货轮询
  useEffect(() => {
    if (recharge.status !== 'waiting' || query.isFetchingMore || query.isPullingToRefresh) return;
    const delay = getForYouRechargePollDelayMs(recharge);
    if (delay == null) return;
    const timer = setTimeout(pollRetry, delay);
    return () => clearTimeout(timer);
  }, [recharge, query.isFetchingMore, query.isPullingToRefresh]);

  // t33：refreshToken 变化（非首次）就换代并后台 revalidate
  const refreshTokenRef = useRef(refreshToken); // slot17
  useEffect(() => {
    if (refreshToken != null && refreshTokenRef.current != null) {
      if (refreshTokenRef.current !== refreshToken) {
        refreshTokenRef.current = refreshToken;
        readyGenerationRef.current += 1;
        firstErrorGateRef.current = true;
        revalidate();
      }
      return;
    }
    refreshTokenRef.current = refreshToken;
  }, [refreshToken, revalidate]);

  // t35（F6）：不在请求、不在下拉、有条目、有 data 时每次挂载写一次首屏缓存与图片 URL
  const savedRef = useRef(false); // slot33
  useEffect(() => {
    if (!persist || savedRef.current || query.fetching || query.isPullingToRefresh || query.items.length === 0) return;
    if (!hasUserId || query.data == null) return;
    savedRef.current = true;
    // 本版 2026-11-21：存格子缩略图 + 键（见 state/feedImageUrlCache 文件头）
    saveFeedImageUrls(
      userId,
      query.items.slice(0, FEED_IMAGE_PREWARM_LIMIT).map((item) => tilePrefetchSource(mapElementTile(item))),
    );
    saveCachedForYouData(userId, query.data);
  }, [persist, query.fetching, query.isPullingToRefresh, query.items, query.data, hasUserId, userId]);

  /** t37：下拉刷新 */
  const refresh = useCallback(() => {
    if (hasUserId) clearCachedForYouData(userId);
    recoveryRequestRef.current = false;
    failedOutsideRecoveryRef.current = false;
    readyGenerationRef.current += 1;
    firstErrorGateRef.current = true;
    savedRef.current = false;
    refreshQuery();
  }, [refreshQuery, hasUserId, userId]);

  /** t38：到底加载；waiting 时交给轮询，given-up 后只有 nextPageCursor 变了才重取 */
  const loadMore = useCallback((): boolean => {
    if (suppressRef.current) return false;
    const status = rechargeStatusRef.current;
    if (status === 'waiting') return false;
    if (status !== 'given-up') {
      const started = fetchMore();
      if (started) recoveryRequestRef.current = false;
      return started;
    }
    const cursor = dataNextCursorRef.current;
    if (cursor == null || cursor === givenUpCursorRef.current) return false;
    givenUpCursorRef.current = cursor;
    if (!retryCurrentPage()) return false;
    recoveryRequestRef.current = false;
    return true;
  }, [fetchMore, retryCurrentPage]);

  const hideItems = suppressContent ? query.error == null : false;
  const tiles = hideItems ? (EMPTY as ElementTileDto[]) : query.items;
  // 页面模型：映射和 ApiFeedRepository 共用 mapElementTile（m3455 mapElementTilesToMasonryElements）
  const elements = useMemo(() => tiles.map(mapElementTile), [tiles]);
  const isFirstPageMissing = !query.fetching && !query.hasResolvedFirstPage && query.error != null && tiles.length === 0;

  return {
    elements,
    loading: query.fetching || hideItems,
    isFetchingMore: query.isFetchingMore,
    isPullingToRefresh: query.isPullingToRefresh,
    isImpressionTrackingReady: query.hasResolvedFirstPage,
    isFirstPageMissing,
    error: query.error,
    hasNextPage: suppressContent ? false : query.hasNextPage,
    canFetchMore: suppressContent ? false : query.canFetchMore,
    showTailSkeletons: tiles.length > 0 && (query.isFetchingMore || recharge.status === 'waiting'),
    nextPageCursor: suppressContent ? null : dataNextCursor,
    loadMore,
    refresh,
  };
}
