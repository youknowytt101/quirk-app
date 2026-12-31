/**
 * Following：关注的人保存元素的动态（m3434 FeedItemContent 的 following 分支）。
 * 参考版是一条一组（头像 + 「谁存到了哪里」+ 一排元素），左右 spacing.sm，条目之间 feedSeparator 32。
 * 【本版 2026-11-29】用户要求关注挪进首页频道栏后，内容改成和推荐一样的两列瀑布流（ForYouFeed 的格子 / 间距 / 预留）：
 * 一条一格，头像和「存到哪里」那一行不再显示。
 * 【本版 2026-12-21】用户定：内容是关注的人发布的帖子 + 他们收藏的帖子，严格按时间、一条不漏（useFollowingFeed）；
 * 时间线布局下，收藏来的在卡片顶上标「某某收藏了」，有新帖时顶上浮出提示（NewPostsPill），点了回顶并刷新。顶部「寻找你的朋友」卡片照旧放在列表头。
 */
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { DEFAULT_MINIMUM_DRAW_DISTANCE_VIEWPORTS, HOME_END_REACHED_THRESHOLD, useMasonryListProps } from '../../components/masonryDefaults';
import { useStableCallback } from '../../utils/useStableCallback';
import type { FeedElement } from '@quirk/data';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { useOpenElementViewer, type ElementViewerNavigateParams } from '../../navigation/openElementViewer';
import { scrollListToTop } from '../../state/scrollToTop';
import { useTabListReselect, type ScrollableHandle } from '../../state/tabReselect';
import { DEFAULT_GRID_GAP, DEFAULT_NUM_COLUMNS, getBarReservedSpace } from '../../theme/barConstants';
import { FeedEmptyState, FeedErrorState, MasonrySkeleton } from '../shared/FeedStates';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../shared/moveToCluster/useElementMoveLongPress';
import { ContactsDataDisclosureDialog } from './ContactsDataDisclosureDialog';
import { ContactsSyncCard } from './ContactsSyncCard';
import { MasonryTile } from '../shared/tiles/MasonryTile';
import { useContactsSyncCard } from './useContactsSyncCard';
import type { ChromeScrollHandler } from '../../components/collapsibleHeader';
import { useFollowingFeed } from '@quirk/data/queries/useFollowingFeed';
import { useImpressionTracking } from '../recommendation/impressionTracking';
import { INTERACTION_SOURCE, type InteractionContext } from '@quirk/data/models/interactions';
import { markTimelineCardSaved } from '@quirk/data/queries/timelineCards';
import { useWithoutBlocked } from '@quirk/data/state/relationships';
import { useHomeFeedLayout } from '../../state/homeFeedLayout';
import { dismissTimelinePost } from '../shared/timeline/dismissedPosts';
import { NewPostsPill } from './NewPostsPill';
import { useFollowingNewPosts } from './useFollowingNewPosts';
import { useTimelineLayout } from '../timeline/useTimelineLayout';
import { TimelineSkeleton } from '../timeline/TimelineSkeleton';

const FOLLOWING_CONTEXT: InteractionContext = { source: INTERACTION_SOURCE.Following };
const HALF_GAP = DEFAULT_GRID_GAP / 2;

type Props = {
  headerHeight: number;
  scrollHandler: ChromeScrollHandler;
  /** 打开元素页后的导航（m3434 openElementViewer 的 onNavigate） */
  onOpenViewer: (params: ElementViewerNavigateParams) => void;
  /** 是否 Home pager 当前页（6g） */
  pagerActive: boolean;
  /** 通讯录卡片 synced 态主按钮：去活动页 Suggestions（m3434 t14 → Routes.ACTIVITY） */
  onOpenActivitySuggestions: () => void;
  /** 首页顶栏对齐用（useCollapsibleHeaderList），和分类列表一样 */
  listRef?: MutableRefObject<ScrollableHandle | null>;
  onContentSizeChange?: () => void;
};

export function FollowingFeed({ headerHeight, scrollHandler, onOpenViewer, pagerActive, onOpenActivitySuggestions, listRef, onContentSizeChange }: Props) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // m3434 → m3451 useFollowingFeed（S4 / F5：经 m2614 分页钩子）；2026-12-21 起服务端按一条一格给，严格按时间
  const { elements: loaded, loading, isPullingToRefresh, error, refresh, loadMore } = useFollowingFeed();
  const elements = useWithoutBlocked(loaded);
  // m3455 useTabReselect（6g）
  const reselect = useTabListReselect({ pagerActive, refresh, listRef });
  const timelineOn = useHomeFeedLayout() === 'timeline';
  // 有新帖的提示（2026-12-21，只在时间线布局）
  const focused = useIsFocused();
  const { newPosts, clear: clearNewPosts } = useFollowingNewPosts({ enabled: timelineOn && pagerActive && focused && loaded.length > 0, loaded });
  const toTopAfterRefresh = useRef(false);
  const showNewPosts = () => {
    clearNewPosts();
    toTopAfterRefresh.current = true;
    scrollListToTop(reselect.listRef.current);
    refresh();
  };
  // 新帖插到最前时列表会保持原来看的那条不动，刷新完再回一次顶
  const wasRefreshing = useRef(false);
  useEffect(() => {
    const finished = wasRefreshing.current && !isPullingToRefresh;
    wasRefreshing.current = isPullingToRefresh;
    if (!finished || !toTopAfterRefresh.current) return;
    toTopAfterRefresh.current = false;
    const frame = requestAnimationFrame(() => scrollListToTop(reselect.listRef.current));
    return () => cancelAnimationFrame(frame);
  }, [isPullingToRefresh, reselect.listRef]);
  // 长按保存（m3434 t2 → m2643 useElementMoveLongPress，6j-2）
  const moveLongPress = useElementMoveLongPress({
    attribution: FOLLOWING_CONTEXT,
    notInterested: timelineOn ? dismissTimelinePost : true,
    onSaved: markTimelineCardSaved,
  });
  // 推荐 V2 埋点：一格 = 一个元素，名次用格子下标（以前一条一组，组里的元素都算曝光）
  const impressionPairs = useImpressionTracking({ enabled: pagerActive, userInteractionSource: INTERACTION_SOURCE.Following });
  // 打开元素页：整条 feed 的元素，翻到底继续拉下一页（同推荐的 m2645 useOpenElementViewer）
  const { openById, openTile } = useOpenElementViewer({
    elements,
    userInteractionSource: INTERACTION_SOURCE.Following,
    onNavigate: onOpenViewer,
  });
  // 时间线布局（2026-12-17，侧边栏切换；瀑布流布局下 timeline.on = false，下面照旧）
  const timeline = useTimelineLayout({
    on: useHomeFeedLayout() === 'timeline',
    listKey: 'home:following',
    items: elements,
    pagerActive,
    openById,
    onLongPress: (el) => moveLongPress.onLongPressElement(el.id),
    onSave: (el) => moveLongPress.openMoveSheet(el.id),
    source: INTERACTION_SOURCE.Following,
  });
  const { withViewabilityPairs } = timeline;
  const viewabilityPairs = useMemo(() => withViewabilityPairs(impressionPairs), [impressionPairs, withViewabilityPairs]);
  // m3434 → m3448 useContactsSyncCard：顶部「寻找你的朋友」卡片 + 数据披露弹窗
  const contactsSync = useContactsSyncCard();
  // 不是当前页只留屏幕里的格子
  const masonryListProps = useMasonryListProps({ minimumDrawDistanceViewports: pagerActive ? DEFAULT_MINIMUM_DRAW_DISTANCE_VIEWPORTS : 0 });
  const onTileLongPress = useStableCallback((el: FeedElement) => moveLongPress.onLongPressElement(el.id));
  const columnWidth = (width - DEFAULT_GRID_GAP * (DEFAULT_NUM_COLUMNS + 1)) / DEFAULT_NUM_COLUMNS;

  // m3434 t14：主按钮。synced → hideCard + 去活动页 Suggestions；notSynced → syncContacts
  const onContactsPrimaryPress = () => {
    if (contactsSync.cardState === 'synced') {
      contactsSync.hideCard();
      onOpenActivitySuggestions();
      return;
    }
    void contactsSync.syncContacts();
  };

  const contactsDisclosure = <ContactsDataDisclosureDialog {...contactsSync.contactsDataDisclosure} />;

  // 错误态 / 空态只在没有任何元素时显示（已有内容时翻页失败保留内容）；Retry = refresh
  if (loading && elements.length === 0) return timeline.on ? <TimelineSkeleton topInset={headerHeight} /> : <MasonrySkeleton topInset={headerHeight} />;
  if (error && elements.length === 0) return <FeedErrorState topInset={headerHeight} onRetry={refresh} />;
  if (elements.length === 0) return <FeedEmptyState topInset={headerHeight} subtitleKey="home.feedEmptyStateSubtitleFollowing" />;

  return (
    <>
      {/* m3434 FollowingFeedContent：CustomRefreshControl enabled、indicatorTopInset = 页头高度 */}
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
            data={elements}
            masonry={!timeline.on}
            numColumns={timeline.on ? 1 : DEFAULT_NUM_COLUMNS}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) =>
              timeline.on ? (
                timeline.renderItem({ item })
              ) : (
                <View style={styles.tileContainer}>
                  <MasonryTile element={item} width={columnWidth} onPress={openTile} onLongPress={onTileLongPress} />
                </View>
              )
            }
            ListHeaderComponent={
              contactsSync.cardState !== 'hidden' ? (
                <View style={styles.contactsCardContainer}>
                  <ContactsSyncCard
                    state={contactsSync.cardState}
                    loading={contactsSync.isSyncing}
                    onPrimaryPress={onContactsPrimaryPress}
                    onHidePress={contactsSync.hideCard}
                  />
                </View>
              ) : null
            }
            viewabilityConfigCallbackPairs={viewabilityPairs}
            onScroll={onScroll}
            scrollEventThrottle={16}
            onEndReached={loadMore}
            onEndReachedThreshold={HOME_END_REACHED_THRESHOLD}
            onContentSizeChange={onContentSizeChange}
            {...masonryListProps}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: timeline.on ? 0 : HALF_GAP,
              paddingTop: headerHeight,
              paddingBottom: getBarReservedSpace(insets.bottom) + HALF_GAP,
            }}
          />
        )}
      </CustomRefreshControl>
      <NewPostsPill posts={timelineOn && !isPullingToRefresh ? newPosts : []} top={headerHeight + 8} onPress={showNewPosts} />
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
      {contactsDisclosure}
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  tileContainer: { padding: HALF_GAP },
  /** m3434 contactsCardContainer；瀑布流两边只有半个间距，卡片再往里缩到和原来一样的 spacing.sm */
  contactsCardContainer: { marginHorizontal: theme.spacing.sm - HALF_GAP, marginTop: HALF_GAP, marginBottom: theme.spacing.md },
}));
