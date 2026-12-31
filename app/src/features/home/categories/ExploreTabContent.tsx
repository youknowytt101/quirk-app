/**
 * 对应m3207 ExploreTabContent：一个标签页 = 瀑布流（两列，同首页）+ 通栏表头里的精选合集轮播。
 * - 本版（用户要求，2026-11-17）：首页分类页不再放精选合集轮播，只有 For You 页顶部有（见 HomePages）；
 *   所以这里不再拉合集（m3207 的 useExploreFeaturedClusters / useExploreCategorySpotlights），只剩瀑布流
 * - 列表 contentContainer paddingBottom spacing.lg，再加上给底部栏让出的空间
 * 加载时网格是两列骨架（参考版表头还有精选骨架 m3216，表头去掉后不再有）。
 * 2026-11-17 首页与探索页合并：分类页挂在首页浮动顶栏 + 分类栏下面，
 * topInset = 顶栏 + 分类栏高度，scrollHandler 接首页顶栏收起（collapsibleHeader）。
 */
import { useMemo, type MutableRefObject } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { spacing } from '@quirk/tokens/tokens';
import { EmptyState } from '../../../components/EmptyState';
import { CustomRefreshControl } from '../../../components/CustomRefreshControl';
import { ReanimatedFlashList } from '../../../components/ReanimatedFlashList';
import { useOpenElementViewer, type ElementViewerNavigateParams } from '../../../navigation/openElementViewer';
import { FeedErrorState, MasonrySkeleton } from '../../shared/FeedStates';
import { MoveToClusterSheet } from '../../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../../shared/moveToCluster/useElementMoveLongPress';
import { MasonryTile } from '../../shared/tiles/MasonryTile';
import { DEFAULT_GRID_GAP, DEFAULT_NUM_COLUMNS, getBarReservedSpace } from '../../../theme/barConstants';
import { useTabListReselect, type ScrollableHandle } from '../../../state/tabReselect';
import { DEFAULT_MINIMUM_DRAW_DISTANCE_VIEWPORTS, HOME_END_REACHED_THRESHOLD, useMasonryListProps } from '../../../components/masonryDefaults';
import { useStableCallback } from '../../../utils/useStableCallback';
import type { FeedElement } from '@quirk/data';
import { markTimelineCardSaved } from '@quirk/data/queries/timelineCards';
import { useWithoutBlocked } from '@quirk/data/state/relationships';
import { useHomeFeedLayout } from '../../../state/homeFeedLayout';
import { dismissTimelinePost } from '../../shared/timeline/dismissedPosts';
import { useTimelineLayout } from '../../timeline/useTimelineLayout';
import { TimelineSkeleton } from '../../timeline/TimelineSkeleton';
import { HEADER_SCROLL_EVENT_THROTTLE, type ChromeScrollHandler } from '../../../components/collapsibleHeader';
import { useChannelElements, useExploreCategoryElements } from '@quirk/data/queries/exploreQueries';
import { useTranslation } from 'react-i18next';
import { useImpressionTracking } from '../../recommendation/impressionTracking';
import { INTERACTION_SOURCE } from '@quirk/data/models/interactions';

const HALF_GAP = DEFAULT_GRID_GAP / 2;
/** m3207 _closure0_slot21：元素实传页大小 */
const EXPLORE_ELEMENTS_PAGE_SIZE = 40;

type Props = {
  tabKey: string;
  /** 首页发现页频道（2026-11-29）：给了就拉 channelElements，不拉分类元素；空频道显示「还没有内容」而不是一直骨架 */
  channel?: string;
  /** list：元素页轮播用的来源列表（KI-55） */
  /** 打开元素页后的导航（m3207 useOpenElementViewer 的 onNavigate） */
  onOpenViewer: (params: ElementViewerNavigateParams) => void;
  /** 是否当前显示的页（6g；首页里 = 停在 For You 页且选中这个分类） */
  pagerActive: boolean;
  /** 列表顶部留白（首页浮动顶栏 + 分类栏高度） */
  topInset?: number;
  /** 首页顶栏随滚动收起 */
  scrollHandler?: ChromeScrollHandler;
  /** 外部拿列表实例（首页分类页对齐顶栏，见 collapsibleHeader useCollapsibleHeaderList） */
  listRef?: MutableRefObject<ScrollableHandle | null>;
  onContentSizeChange?: () => void;
};

export function ExploreTabContent({ tabKey, channel, onOpenViewer, pagerActive, topInset = 0, scrollHandler, listRef, onContentSizeChange }: Props) {
  const { width } = useWindowDimensions();
  // 不是当前页只留屏幕里的格子
  const masonryListProps = useMasonryListProps({ minimumDrawDistanceViewports: pagerActive ? DEFAULT_MINIMUM_DRAW_DISTANCE_VIEWPORTS : 0 });
  const insets = useSafeAreaInsets();
  // 长按保存（m3207 t23 → m2643 useElementMoveLongPress，6j-2）
  const timelineOn = useHomeFeedLayout() === 'timeline';
  const moveLongPress = useElementMoveLongPress({
    attribution: { source: INTERACTION_SOURCE.Explore, contextId: tabKey },
    notInterested: timelineOn ? dismissTimelinePost : true,
    onSaved: markTimelineCardSaved,
  });
  // m3207：四个钩子都调，按是不是 Featured 标签开关（S4：Explore 迁 urql）。本版去掉了合集那两个（见文件头）；
  // 首页分类栏只有服务端分类、没有 Featured 标签（For You 即原 Featured / All），所以 Featured 元素那一路也不要了，只拉分类元素。
  // 参考版的 categoryId 是 findExploreCategoryForTabKey(tabKey, cache-only 的分类列表).id；本版分类标签的 key 就是分类 id，直接用
  const { t } = useTranslation();
  const categoryQuery = useExploreCategoryElements({ categoryId: tabKey, enabled: channel == null, pageSize: EXPLORE_ELEMENTS_PAGE_SIZE });
  const channelQuery = useChannelElements({ channel, enabled: channel != null, pageSize: EXPLORE_ELEMENTS_PAGE_SIZE });
  const elementsQuery = channel != null ? channelQuery : categoryQuery;
  // 按 id 去重（2026-11-30）：推荐不排除看过的时候同一张图可能被排进好几页，
  // 同一 key 出现两次 FlashList 瀑布流会把格子排到看不见的地方
  const rawItems = useWithoutBlocked(elementsQuery.elements);
  const items = useMemo(() => {
    const seen = new Set<string>();
    return rawItems.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
  }, [rawItems]);
  const { refresh, loadMore } = elementsQuery;
  // m3207 → m2645 useOpenElementViewer（S6 / F12）
  const { openById, openTile } = useOpenElementViewer({
    elements: items,
    userInteractionSource: INTERACTION_SOURCE.Explore,
    interactionContextId: tabKey,
    onNavigate: onOpenViewer,
  });
  // m3207 useTabReselect（6g）
  const reselect = useTabListReselect({ pagerActive, refresh, listRef });
  // 推荐 V2 埋点（本版 2026-11-25）：分类页曝光，上下文 = 分类 id
  const impressionPairs = useImpressionTracking({ enabled: pagerActive, userInteractionSource: INTERACTION_SOURCE.Explore, contextId: tabKey });
  // 时间线布局（2026-12-17，侧边栏切换；瀑布流布局下 timeline.on = false，下面照旧）
  const timeline = useTimelineLayout({
    on: useHomeFeedLayout() === 'timeline',
    listKey: `home:${tabKey}`,
    items,
    pagerActive,
    openById,
    onLongPress: (el) => moveLongPress.onLongPressElement(el.id),
    onSave: (el) => moveLongPress.openMoveSheet(el.id),
    source: INTERACTION_SOURCE.Explore,
  });
  const { withViewabilityPairs } = timeline;
  const viewabilityPairs = useMemo(() => withViewabilityPairs(impressionPairs), [impressionPairs, withViewabilityPairs]);
  const onTileLongPress = useStableCallback((el: FeedElement) => moveLongPress.onLongPressElement(el.id));

  const columnWidth = (width - DEFAULT_GRID_GAP * (DEFAULT_NUM_COLUMNS + 1)) / DEFAULT_NUM_COLUMNS;

  // m3207 出错时只留空列表 + 下拉刷新、没有错误文案；这里加重试是为满足「不出现无提示空白页」，属有意偏离
  if (elementsQuery.error && !elementsQuery.loading && items.length === 0) return <FeedErrorState topInset={topInset} onRetry={refresh} />;
  // m3207：showSkeleton = isLoadingInitial || (列表为空 && 没出错)，空列表一直显示骨架
  // 频道页：加载完还是空的就显示空状态（新频道开始时内容少）
  const channelEmpty = channel != null && !elementsQuery.isLoadingInitial && !elementsQuery.loading && items.length === 0;
  const showSkeleton = !channelEmpty && (elementsQuery.isLoadingInitial || items.length === 0);

  return (
    <View style={styles.tabContent}>
      {/* m3207 ExploreTabContent → BaseFlashList(m2325) → m2461 CustomRefreshControl；挂在首页时 inset = 顶栏 + 分类栏 */}
      <CustomRefreshControl
        isRefreshing={elementsQuery.isPullingToRefresh}
        onRefresh={refresh}
        onScroll={scrollHandler}
        scrollY={reselect.scrollY}
        indicatorTopInset={topInset}
      >
        {({ onScroll }) => (
          <ReanimatedFlashList
            // m3207 → m2325：drawDistance 至少一屏、removeClippedSubviews 缺省 true（F16）
            {...masonryListProps}
            // 换布局整条列表重建（瀑布流 / 单列的格子测量和回收池不通用）
            key={timeline.on ? 'timeline' : 'masonry'}
            ref={reselect.listRef as never}
            data={showSkeleton ? [] : items}
            viewabilityConfigCallbackPairs={viewabilityPairs}
            masonry={!timeline.on}
            numColumns={timeline.on ? 1 : DEFAULT_NUM_COLUMNS}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={
              channelEmpty ? (
                <EmptyState inline description={t('home.channelEmpty')} />
              ) : showSkeleton ? (
                timeline.on ? (
                  <TimelineSkeleton />
                ) : (
                  <View style={{ marginHorizontal: -HALF_GAP }}>
                    <MasonrySkeleton topInset={-HALF_GAP} />
                  </View>
                )
              ) : null
            }
            renderItem={({ item }) =>
              timeline.on ? (
                timeline.renderItem({ item })
              ) : (
                <View style={styles.tileContainer}>
                  <MasonryTile element={item} width={columnWidth} onPress={openTile} onLongPress={onTileLongPress} />
                </View>
              )
            }
            onEndReached={loadMore}
            onEndReachedThreshold={HOME_END_REACHED_THRESHOLD}
            showsVerticalScrollIndicator={false}
            onScroll={onScroll}
            onContentSizeChange={onContentSizeChange}
            scrollEventThrottle={HEADER_SCROLL_EVENT_THROTTLE}
            contentContainerStyle={{
              paddingHorizontal: timeline.on ? 0 : HALF_GAP,
              paddingTop: topInset,
              paddingBottom: spacing.lg + getBarReservedSpace(insets.bottom),
            }}
          />
        )}
      </CustomRefreshControl>
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
    </View>
  );
}

const styles = StyleSheet.create(() => ({
  tabContent: { flex: 1 },
  tileContainer: { padding: HALF_GAP },
}));
