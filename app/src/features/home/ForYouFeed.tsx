/**
 * For You：两列瀑布流（m2325 BaseFlashList masonry，DEFAULT_NUM_COLUMNS 2 / DEFAULT_GRID_GAP 参考版 12，现 2）。
 * 列表左右内边距 = 格子间距的一半，每个格子四周再各留一半，合起来格子之间 12、屏幕边 12。
 * 顶部让出浮动顶栏，底部让出动态栏。
 */
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { DEFAULT_MINIMUM_DRAW_DISTANCE_VIEWPORTS, HOME_END_REACHED_THRESHOLD, useMasonryListProps } from '../../components/masonryDefaults';
import { useStableCallback } from '../../utils/useStableCallback';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactElement } from 'react';
import { useViewerId } from '@quirk/data/state/session';
import { useForYouReturnRefresh } from './useForYouReturnRefresh';
import type { ViewToken } from '@shopify/flash-list';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import type { FeedElement } from '@quirk/data';
import { useOpenElementViewer, type ElementViewerNavigateParams } from '../../navigation/openElementViewer';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../shared/moveToCluster/useElementMoveLongPress';
import { useTabListReselect, type ScrollableHandle } from '../../state/tabReselect';
import { DEFAULT_GRID_GAP, DEFAULT_NUM_COLUMNS, getBarReservedSpace } from '../../theme/barConstants';
import { FeedEmptyState, FeedErrorState, MasonrySkeleton } from '../shared/FeedStates';
import { ForYouFeedSkeleton } from './ForYouFeedSkeleton';
import { ForYouGuardState } from './ForYouGuardState';
import { useEnsureForYouFeedReady } from './useEnsureForYouFeedReady';
import { HoldToSaveCoachmark } from './HoldToSaveCoachmark';
import type { ChromeScrollHandler } from '../../components/collapsibleHeader';
import { MasonryTile } from '../shared/tiles/MasonryTile';
import { abandonFirstImage, markForYouDragged, markForYouMounted, recordTilesViewable } from '../shared/tiles/feedLoadMetrics';
import { useForYouFeed } from './useForYouFeed';
import { useScrollAheadImagePrefetch } from '../shared/useScrollAheadImagePrefetch';
import { useFirstScreenGate } from './useFirstScreenGate';
import { prefetchDisk } from '../../utils/imagePrefetch';
import { hasTileImage, tilePrefetchGetter } from '../shared/tiles/tileImage';
import { PREFETCH_VIEWABILITY_CONFIG } from '../shared/scrollAheadPrefetch';
import { IMPRESSION_VIEWABILITY_CONFIG, useAcknowledgeForYouViewedOnDeparture, useImpressionTracking } from '../recommendation/impressionTracking';
import { INTERACTION_SOURCE } from '@quirk/data/models/interactions';
import { markTimelineCardSaved } from '@quirk/data/queries/timelineCards';
import { useWithoutBlocked } from '@quirk/data/state/relationships';
import { useHomeFeedLayout } from '../../state/homeFeedLayout';
import { dismissTimelinePost } from '../shared/timeline/dismissedPosts';
import { useTimelineLayout } from '../timeline/useTimelineLayout';
import { TimelineSkeleton } from '../timeline/TimelineSkeleton';

const HALF_GAP = DEFAULT_GRID_GAP / 2;

type Props = {
  headerHeight: number;
  scrollHandler: ChromeScrollHandler;
  /** 打开元素页后的导航（m3455 useOpenElementViewer 的 onNavigate） */
  onOpenViewer: (params: ElementViewerNavigateParams) => void;
  /** 是否 Home pager 当前页（6g 重复点标签用；m3455 isActivePage） */
  pagerActive: boolean;
  /** Home 聚焦且停在 For You（m3433 isFocused && activeKey === 'for-you'，m3455 isActive） */
  isActive: boolean;
  /** m3455 onReload 里的 chrome.revealHeader */
  onRevealHeader: () => void;
  /** 列表表头（2026-11-17 首页与探索页合并：All 分类在 feed 顶部放精选合集轮播；2026-12-19 起是首页信息卡 HomeInfoCard） */
  listHeader?: ReactElement;
  /** 下拉刷新 / 重复点标签时一起刷新的表头数据 */
  onRefreshHeader?: () => void;
  /** 外部拿列表实例（首页分类页对齐顶栏，见 collapsibleHeader useCollapsibleHeaderList） */
  listRef?: MutableRefObject<ScrollableHandle | null>;
  onContentSizeChange?: () => void;
};

type GuardProps = Props & {
  /** m3455：reloadToken > 0（回访刷新后重挂）时，守卫 checking 改显示骨架 */
  isReturnReload: boolean;
  firstPageMissingRef: MutableRefObject<boolean>;
};

/**
 * m3455 ForYouFeed：reloadToken（useState 0）+ firstPageMissingRef，接 m3460 useForYouReturnRefresh（S6 / F7）；
 * onReload = revealHeader + reloadToken + 1。守卫以 key `${userId ?? 'signed-out'}:${reloadToken}` 挂载，
 * 回访刷新就是整块重挂（重新过守卫、重新拉第一页）。
 */
export function ForYouFeed(props: Props) {
  const userId = useViewerId();
  const [reloadToken, setReloadToken] = useState(0);
  const firstPageMissingRef = useRef(false);
  const isFirstPageMissing = useCallback(() => firstPageMissingRef.current, []);
  const { onRevealHeader } = props;
  const onReload = useCallback(() => {
    onRevealHeader();
    setReloadToken((n) => n + 1);
  }, [onRevealHeader]);
  useForYouReturnRefresh({ isActive: props.isActive, isActivePage: props.pagerActive, isFirstPageMissing, onReload });
  return (
    <ForYouFeedGuard key={`${userId ?? 'signed-out'}:${reloadToken}`} {...props} isReturnReload={reloadToken > 0} firstPageMissingRef={firstPageMissingRef} />
  );
}

/**
 * m3455 ForYouFeedGuard：首次就绪前（hasReadyOnce false）显示 m3463 守卫态（checking / repairing / error），
 * 包在 guardInset {flex 1, paddingTop: contentTopInset} 里；就绪后才挂 ForYouFeedContent（开始拉 feed）。
 * 「返回刷新且 checking」时改显示骨架（isReturnReload，S6 / F7）。
 *
 * 【本版改动 2026-11-24，基础设施优化议案 B-04】checking / error 不再挡住内容，只有 repairing 才挡：
 * 本版的 ensureForYouFeedReady 只拉一次配置、没有参考版的修复步骤（KI-04），等它只会让首屏晚一个请求。
 * 模拟器冷启动实测 3 次：ForYouDetailed 都等 GetForYouUserConfiguration 返回后才发（配置本身 250–870ms），
 * 上次的 For You 持久化缓存在这段时间里也显示不出来。现在就绪检查照常在后台跑，内容同时挂载并发请求；
 * 配置拉失败不拦内容（feed 自己有错误态和重试）。以后补上修复步骤时，修复中（repairing）仍会挡住。
 */
function ForYouFeedGuard({ isReturnReload, firstPageMissingRef, ...props }: GuardProps) {
  const guard = useEnsureForYouFeedReady({ isActive: props.pagerActive });
  if (!guard.hasReadyOnce && guard.status === 'repairing') {
    const display = 'repairing';
    return (
      <View style={{ flex: 1, paddingTop: props.headerHeight }}>
        <ForYouGuardState status={display} onRetry={guard.retry} />
      </View>
    );
  }
  return <ForYouFeedContent {...props} firstPageMissingRef={firstPageMissingRef} isReturnReload={isReturnReload} />;
}

function ForYouFeedContent({
  headerHeight,
  scrollHandler,
  onOpenViewer,
  pagerActive,
  listHeader,
  onRefreshHeader,
  listRef,
  onContentSizeChange,
  firstPageMissingRef,
  isReturnReload,
}: Props & { firstPageMissingRef: MutableRefObject<boolean>; isReturnReload: boolean }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // m3455 → m2758 useForYouFeed（S4 / F5：经 m2614 分页钩子，第一页 cache-and-network，再进先出缓存再后台刷新）
  const {
    elements,
    loading,
    isPullingToRefresh,
    refresh: refreshFeed,
    loadMore,
    showTailSkeletons,
    isFirstPageMissing,
  } = useForYouFeed({
    isActive: pagerActive,
    // m3455：回访重挂后不用持久化 feed（network-only，首屏解析前不显示内容）
    ignorePersistedFeed: isReturnReload,
  });
  const items = useWithoutBlocked(elements);
  const refresh = useCallback(() => {
    refreshFeed();
    onRefreshHeader?.();
  }, [onRefreshHeader, refreshFeed]);
  // m3455：第一页缺失写进 firstPageMissingRef，给 useForYouReturnRefresh 判断
  firstPageMissingRef.current = isFirstPageMissing;
  // 【本版 2026-11-25】补上 userInteractionSource（参考版传 ForYou；之前漏了，For You 的打开 / 停留全记成 UNSPECIFIED）
  const { openById, openTile } = useOpenElementViewer({
    elements: items,
    userInteractionSource: INTERACTION_SOURCE.ForYou,
    onNavigate: onOpenViewer,
  });
  // ---- 长按保存（m3455 onItemLongPress → m2643 useElementMoveLongPress）：6j-1a 起改用共用 hook ----
  // onSaved：时间线卡片的收藏状态先改本地（2026-12-17）
  const timelineOn = useHomeFeedLayout() === 'timeline';
  const moveLongPress = useElementMoveLongPress({
    attribution: { source: INTERACTION_SOURCE.ForYou },
    notInterested: timelineOn ? dismissTimelinePost : true,
    onSaved: markTimelineCardSaved,
  });
  const handleItemLongPress = useStableCallback((element: FeedElement) => moveLongPress.onLongPressElement(element.id, { slateId: element.slateId ?? null }));
  // 时间线布局（2026-12-17，侧边栏切换；瀑布流布局下 timeline.on = false，下面照旧）
  const timeline = useTimelineLayout({
    on: useHomeFeedLayout() === 'timeline',
    listKey: 'home:forYou',
    items,
    pagerActive,
    openById,
    onLongPress: handleItemLongPress,
    onSave: (element) => moveLongPress.openMoveSheet(element.id, { slateId: element.slateId ?? null }),
    source: INTERACTION_SOURCE.ForYou,
  });
  const columnWidth = (width - DEFAULT_GRID_GAP * (DEFAULT_NUM_COLUMNS + 1)) / DEFAULT_NUM_COLUMNS;
  // m3459 useForYouImagePrefetch：前 12 张、不等 idle、prefetch（内存 + 磁盘），enabled = isActive（F11）。
  // 【本版 2026-11-21】改了三处：
  // - 取格子真正显示的缩略图 URL + `id:thumb` 键（原来取原图 URL，格子一张也用不上）；
  // - 只落盘（Glide 内存缓存按目标尺寸分键，原始尺寸预取进内存命中不了还占内存）；
  // - 不再只取前 12 张：跟着可见范围往前取（X 是新条目一到就预取），首屏那段交给格子自己加载
  // 【本版 2026-12-12】格数按网络和滑速定（shared/scrollAheadPrefetch），首屏闸门放开前不预取（useFirstScreenGate）
  const listKeyRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    listKeyRef.current = items[0]?.id ?? null;
  }, [items]);
  const firstScreen = useFirstScreenGate(items[0]?.id ?? null);
  // 时间线布局的图是另一档缩略图（timeline/TimelineMedia），网格缩略图的预取和首屏闸门都不用
  const onViewableItemsChanged = useScrollAheadImagePrefetch(items, {
    enabled: pagerActive && firstScreen.open && !timeline.on,
    defer: false,
    prefetch: prefetchDisk,
    getUri: tilePrefetchGetter,
  });
  // 推荐行为上报（docs/integration/RECOMMENDATION_PLAN.md）：曝光（m2646 useListImpressionTracking）+ 离开时报已看位置
  // 【本版 2026-11-25】曝光改成两组（参考版 1% + 有效曝光 50% 满 1 秒），走 viewabilityConfigCallbackPairs，带名次
  const impressionPairs = useImpressionTracking({ enabled: pagerActive, userInteractionSource: INTERACTION_SOURCE.ForYou });
  const onViewedPosition = useAcknowledgeForYouViewedOnDeparture(pagerActive, items[0]?.id);
  // 加载指标（feedLoadMetrics）：首图计时起点（第一页出错这次作废；不按「没在加载且没有元素」判空态：
  // 挂载第一帧查询还没发出去时就是这个状态。真空列表等不到首图，切后台时作废）；
  // 进入视口的有图格子判空白，按第一张元素 id 区分是不是新的一份列表，用户拖动过这份列表才算
  useEffect(() => markForYouMounted(), []);
  useEffect(() => {
    if (isFirstPageMissing) abandonFirstImage();
  }, [isFirstPageMissing]);
  const { onDragStart: openFirstScreenOnDrag, onViewable: firstScreenViewable } = firstScreen;
  const onDragStart = useCallback(() => {
    markForYouDragged(listKeyRef.current);
    openFirstScreenOnDrag(listKeyRef.current);
  }, [openFirstScreenOnDrag]);
  // 进入视口（PREFETCH_VIEWABILITY_CONFIG：露出 1% 就算、不等 250ms）：随滚动预取、首屏闸门、空白格子统计。
  // 不等是为了滑速测得准、空白按「刚进来那一刻」判；离开时报已看位置仍走参考版的 IMPRESSION_VIEWABILITY_CONFIG（下面 onViewable）
  const onEnterViewport = useCallback(
    (info: { viewableItems: ViewToken<unknown>[]; changed: ViewToken<unknown>[] }) => {
      // 时间线布局不是网格格子：首屏闸门、空白格子统计都按网格格子算，这里不报
      if (timeline.on) return;
      onViewableItemsChanged(info);
      // 和 MasonryTile 一致：文字元素、没有图 URL 的不画图（tileImage hasTileImage）
      const imageIdsOf = (tokens: ViewToken<unknown>[]) =>
        tokens
          .map((token) => token.item as FeedElement)
          .filter(hasTileImage)
          .map((element) => element.id);
      firstScreenViewable(listKeyRef.current, imageIdsOf(info.viewableItems));
      recordTilesViewable(imageIdsOf(info.changed.filter((token) => token.isViewable)), listKeyRef.current);
    },
    [onViewableItemsChanged, firstScreenViewable, timeline.on],
  );
  const { withViewabilityPairs } = timeline;
  const viewabilityPairs = useMemo(
    () => withViewabilityPairs([...impressionPairs, { viewabilityConfig: PREFETCH_VIEWABILITY_CONFIG, onViewableItemsChanged: onEnterViewport }]),
    [impressionPairs, onEnterViewport, withViewabilityPairs],
  );
  // m3455 useTabReselect（6g）
  const reselect = useTabListReselect({ pagerActive, refresh, listRef });
  // 换了一份列表（第一张元素 id 变了：首次加载、下拉刷新、持久化的上次首屏被新数据换掉）：FlashList 按名次比较可见项，
  // 新旧列表停在同样的名次就不会再回调，首屏闸门等不到这份列表的可见项。下一帧让它重算一次可见项
  const listKey = items[0]?.id ?? null;
  useEffect(() => {
    if (listKey == null) return;
    const frame = requestAnimationFrame(() => {
      (reselect.listRef.current as { recomputeViewableItems?: () => void } | null)?.recomputeViewableItems?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [listKey, reselect.listRef]);

  // 首屏闸门没放开时只渲染屏幕里的格子（drawDistance 0），放开后照 m2325 至少一屏；
  // 不是当前页（左右滑走了）也只留屏幕里的格子，滚动位置照样保留
  const masonryListProps = useMasonryListProps({
    minimumDrawDistanceViewports: pagerActive && (firstScreen.open || timeline.on) ? DEFAULT_MINIMUM_DRAW_DISTANCE_VIEWPORTS : 0,
  });

  // m3455：loading 且没有元素时整屏骨架（参考版是 ForYouFeedSkeleton fillsWindow，本版首屏仍用 MasonrySkeleton，待对照）
  if (loading && items.length === 0) return timeline.on ? <TimelineSkeleton topInset={headerHeight} /> : <MasonrySkeleton topInset={headerHeight} />;
  // 待确认：参考版 m3455 第一页失败时网格只有 HomeFeedEmptyState（!loading 且没有元素），isFirstPageMissing 交给 useForYouReturnRefresh；
  // m2758 onFirstPageError 会先过 ensureForYouFeedReady 再自动 revalidate 一次。本版沿用错误态 + Retry（Retry = refresh）
  if (isFirstPageMissing)
    return <FeedErrorState topInset={headerHeight} onRetry={refresh} titleKey="home.forYouErrorTitle" subtitleKey="home.forYouErrorSubtitle" />;

  // m3453 HomeFeedEmptyState：For You 用 feedEmptyStateSubtitleForYou
  if (items.length === 0) return <FeedEmptyState topInset={headerHeight} subtitleKey="home.feedEmptyStateSubtitleForYou" />;

  // m3455 ForYouFeedContent → BaseFlashList(m2325) → m2461 CustomRefreshControl（indicatorTopInset = 页头高度）
  return (
    <>
      <CustomRefreshControl
        isRefreshing={isPullingToRefresh}
        onRefresh={refresh}
        onScroll={scrollHandler}
        scrollY={reselect.scrollY}
        indicatorTopInset={headerHeight}
      >
        {({ onScroll }) => (
          <ReanimatedFlashList
            // 换布局整条列表重建（瀑布流 / 单列的格子测量和回收池不通用）
            key={timeline.on ? 'timeline' : 'masonry'}
            ref={reselect.listRef as never}
            data={items}
            masonry={!timeline.on}
            numColumns={timeline.on ? 1 : DEFAULT_NUM_COLUMNS}
            keyExtractor={(item) => item.id}
            // 表头外边距对齐格子：瀑布流 = 列表内边距 + 这里各一半间距（同格子），时间线列表没有内边距，这里给满一个间距
            ListHeaderComponent={listHeader != null ? <View style={timeline.on ? styles.headerTimeline : styles.headerMasonry}>{listHeader}</View> : null}
            // m3455 给 MasonryGrid 传 renderItemWrapper = m3208 renderHoldToSaveItemWrapper，
            // 把每个格子包进 HoldToSaveCoachmark（只有 index 0 会显示提示）。
            // scrimBottomInset = m2460 getItemFooterHeight，本版格子没有链接 / 商品页脚，恒为 0。
            renderItem={({ item, index }) =>
              timeline.on ? (
                timeline.renderItem({ item })
              ) : (
                <View style={styles.tileContainer}>
                  <HoldToSaveCoachmark index={index} scrimBottomInset={0}>
                    <MasonryTile element={item} width={columnWidth} onPress={openTile} onLongPress={handleItemLongPress} forYou />
                  </HoldToSaveCoachmark>
                </View>
              )
            }
            onScroll={onScroll}
            onScrollBeginDrag={onDragStart}
            onContentSizeChange={onContentSizeChange}
            // m3455 显式传 scrollEventThrottle 16
            scrollEventThrottle={16}
            onEndReached={loadMore}
            onViewableItemsChanged={onViewedPosition}
            viewabilityConfig={IMPRESSION_VIEWABILITY_CONFIG}
            viewabilityConfigCallbackPairs={viewabilityPairs}
            onEndReachedThreshold={HOME_END_REACHED_THRESHOLD}
            // m2325：drawDistance 至少一屏、removeClippedSubviews 缺省 true（F16）
            {...masonryListProps}
            // m3455 ListFooterComponent：showTailSkeletons（m2758：已有元素且正在取下一页或补货 waiting）时一组 ForYouFeedSkeleton
            ListFooterComponent={showTailSkeletons ? timeline.on ? <TimelineSkeleton rows={2} /> : <ForYouFeedSkeleton /> : null}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: timeline.on ? 0 : HALF_GAP,
              paddingTop: headerHeight,
              paddingBottom: getBarReservedSpace(insets.bottom) + HALF_GAP,
            }}
          />
        )}
      </CustomRefreshControl>
      {/* 待确认：参考版 MOVE 面板从网格长按打开时的标题文案没取证，沿用整理态的 cluster.move */}
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
    </>
  );
}

const styles = StyleSheet.create(() => ({
  tileContainer: { padding: HALF_GAP },
  headerMasonry: { padding: HALF_GAP },
  headerTimeline: { paddingHorizontal: DEFAULT_GRID_GAP, paddingTop: DEFAULT_GRID_GAP, paddingBottom: DEFAULT_GRID_GAP },
}));
