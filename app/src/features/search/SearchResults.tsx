/**
 * 搜索结果（m3504 SearchResults，挂在 m3496 SearchScreen 里，提交搜索后原地替换默认页）。
 *
 * 标签 2026-12-23 用户要求照同类产品：热门 / 最新 / 用户 / 视频 / 照片，打开停在热门（参考版是 元素 / 合集 / 用户；合集标签去掉，联想里还能直接点进合集）。
 * - 热门、最新：帖子时间线（卡片、菜单、评论同首页时间线，timeline/useTimelineLayout），不跟首页的瀑布流 / 时间线设置走
 * - 视频、照片：两列瀑布流，只出有视频 / 图片的帖子，排序同热门
 * - 用户：m3243 SearchProfilesTab → SearchUsers，用户行
 * 服务端按帖子搜，一条多图帖子只出一格；命中和排序规则在 server content/searchPosts.ts。
 * - 空态：explore.searchElementsEmptyTitle / searchProfilesEmptyTitle + explore.searchEmptyHint
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, View, useWindowDimensions } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { repositories } from '@quirk/data';
import { INTERACTION_SOURCE, type InteractionContext } from '@quirk/data/models/interactions';
import type { ProfileConnection } from '@quirk/data/models/profile';
import type { SearchResultTabKey } from '@quirk/data/models/search';
import { useExploreSearchElements, useExploreSearchProfiles } from '@quirk/data/queries/searchQueries';
import { markTimelineCardSaved } from '@quirk/data/queries/timelineCards';
import { useWithoutBlocked } from '@quirk/data/state/relationships';
import { LogoSpinner } from '../../components/LogoSpinner';
import { EmptyState } from '../../components/EmptyState';
import { ExpandingIconTabBar, type IconTab } from '../../components/ExpandingIconTabBar';
import { ClockIcon } from '../../components/icons/AppIcons';
import { FlameIcon, ImageIcon, UsersIcon, VideoIcon } from '../../components/icons';
import { HorizontalPager, type HorizontalPagerHandle } from '../../components/HorizontalPager';
import { useMasonryListProps } from '../../components/masonryDefaults';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { useOpenElementViewer, type ElementViewerNavigateParams } from '../../navigation/openElementViewer';
import { ensureSignedIn } from '../../navigation/requireSignIn';
import { scrollActiveToTop, useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';
import { DEFAULT_GRID_GAP, DEFAULT_NUM_COLUMNS } from '../../theme/barConstants';
import { prefetchDisk } from '../../utils/imagePrefetch';
import { useImpressionTracking } from '../recommendation/impressionTracking';
import { ConnectionListItem } from '../shared/ConnectionListItem';
import { FeedErrorState, MasonrySkeleton } from '../shared/FeedStates';
import { MoveToClusterSheet } from '../shared/moveToCluster/MoveToClusterSheet';
import { useElementMoveLongPress } from '../shared/moveToCluster/useElementMoveLongPress';
import { PREFETCH_VIEWABILITY_CONFIG } from '../shared/scrollAheadPrefetch';
import { MasonryTile } from '../shared/tiles/MasonryTile';
import { tilePrefetchGetter } from '../shared/tiles/tileImage';
import { useScrollAheadImagePrefetch } from '../shared/useScrollAheadImagePrefetch';
import { dismissTimelinePost } from '../shared/timeline/dismissedPosts';
import { TimelineSkeleton } from '../timeline/TimelineSkeleton';
import { useTimelineLayout } from '../timeline/useTimelineLayout';

const HALF_GAP = DEFAULT_GRID_GAP / 2;
/** 时间线一屏一两条，不用参考版的 120 */
const POSTS_PAGE_SIZE = 40;

type Props = {
  searchTerm: string;
  /** 搜索页在前台（自动播放、曝光只认这时） */
  focused: boolean;
  bottomInset: number;
  /** 打开元素页后的导航（m3230 useOpenElementViewer 的 onNavigate） */
  onOpenViewer: (params: ElementViewerNavigateParams) => void;
  onProfilePress: (userId: string) => void;
};

/** 标签顺序（用户定）；文案 search.tabs.<key> */
const TAB_KEYS: SearchResultTabKey[] = ['top', 'latest', 'profiles', 'videos', 'photos'];

const TAB_ICONS: Record<SearchResultTabKey, IconTab['Icon']> = { top: FlameIcon, latest: ClockIcon, profiles: UsersIcon, videos: VideoIcon, photos: ImageIcon };

const SEARCH_CONTEXT: InteractionContext = { source: INTERACTION_SOURCE.Search };

export function SearchResults({ searchTerm, focused, bottomInset, onOpenViewer, onProfilePress }: Props) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const pagerX = useSharedValue(0);
  const pagerRef = useRef<HorizontalPagerHandle>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const tabs = useMemo(() => TAB_KEYS.map((key) => ({ key, title: t(`search.tabs.${key}`), Icon: TAB_ICONS[key] })), [t]);

  // 换了搜索词回到热门（m3496 activeResultTab 随提交重置）
  useEffect(() => {
    setActiveIndex(0);
    pagerRef.current?.goToPage(0, false);
  }, [searchTerm]);

  const onTabPress = useCallback((index: number) => pagerRef.current?.goToPage(index), []);

  return (
    <View style={styles.fill}>
      <ExpandingIconTabBar
        tabs={tabs}
        pagerX={pagerX}
        layoutWidth={width}
        activeIndex={activeIndex}
        onTabPress={onTabPress}
        onActivePress={scrollActiveToTop}
        testIDPrefix="search.result"
      />
      <View style={styles.fill}>
        <HorizontalPager
          ref={pagerRef}
          pageCount={TAB_KEYS.length}
          pagerX={pagerX}
          onIndexChange={setActiveIndex}
          renderPage={(index) => {
            const key = TAB_KEYS[index];
            if (key == null) return null;
            const common = { searchTerm, bottomInset, active: focused && activeIndex === index };
            const reactKey = `${key}:${searchTerm}`;
            if (key === 'profiles') return <ProfilesTab key={reactKey} {...common} onPress={onProfilePress} />;
            if (key === 'videos' || key === 'photos') return <MediaTab key={reactKey} {...common} media={key} onOpenViewer={onOpenViewer} />;
            return <PostsTab key={reactKey} {...common} order={key} onOpenViewer={onOpenViewer} />;
          }}
        />
      </View>
    </View>
  );
}

type TabProps = {
  searchTerm: string;
  bottomInset: number;
  /** 当前标签且页面在前台（曝光、自动播放、点顶栏回顶只认这时） */
  active: boolean;
};
type ElementTabProps = TabProps & { onOpenViewer: (params: ElementViewerNavigateParams) => void };

function EmptyResults({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  return <EmptyState title={t(titleKey)} description={t('explore.searchEmptyHint')} />;
}

/** 搜出来的帖子：去掉本次会话里拉黑的，翻页期间排行变了重复出现的也去掉（同 key 会把格子排丢） */
function useSearchPosts(options: Parameters<typeof useExploreSearchElements>[0], active: boolean, onOpenViewer: ElementTabProps['onOpenViewer']) {
  const search = useExploreSearchElements(options);
  const visible = useWithoutBlocked(search.elements, { keepMuted: true });
  const items = useMemo(() => [...new Map(visible.map((e) => [e.id, e])).values()], [visible]);
  const { openById, openTile } = useOpenElementViewer({
    elements: items,
    userInteractionSource: INTERACTION_SOURCE.Search,
    onNavigate: onOpenViewer,
  });
  // 推荐 V2 埋点（本版 2026-11-25）：搜索结果曝光，名次 = 结果下标
  const impressionPairs = useImpressionTracking({ enabled: active && items.length > 0, userInteractionSource: INTERACTION_SOURCE.Search });
  return { search, items, openById, openTile, impressionPairs, status: listStatus(search.loading, search.error, items.length) };
}

/** 热门 / 最新：帖子时间线 */
function PostsTab({ searchTerm, bottomInset, active, order, onOpenViewer }: ElementTabProps & { order: 'top' | 'latest' }) {
  const { theme } = useUnistyles();
  // 点顶栏回顶（2026-12-19，state/scrollToTop）：只认当前标签
  const listRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(listRef, active);
  const listProps = useMasonryListProps();
  const { search, items, openById, impressionPairs, status } = useSearchPosts(
    { searchTerm, sortBy: order === 'top' ? 'popular' : 'latest', pageSize: POSTS_PAGE_SIZE },
    active,
    onOpenViewer,
  );
  const moveLongPress = useElementMoveLongPress({ attribution: SEARCH_CONTEXT, notInterested: dismissTimelinePost, onSaved: markTimelineCardSaved });
  const timeline = useTimelineLayout({
    on: true,
    listKey: `search:${order}`,
    items,
    pagerActive: active,
    openById,
    onLongPress: (el) => moveLongPress.onLongPressElement(el.id),
    onSave: (el) => moveLongPress.openMoveSheet(el.id),
    source: INTERACTION_SOURCE.Search,
  });
  const { withViewabilityPairs } = timeline;
  const viewabilityPairs = useMemo(() => withViewabilityPairs(impressionPairs), [impressionPairs, withViewabilityPairs]);

  if (status === 'loading') return <TimelineSkeleton />;
  if (status === 'error') return <FeedErrorState topInset={0} onRetry={search.refresh} />;
  if (items.length === 0) return <EmptyResults titleKey="explore.searchElementsEmptyTitle" />;

  return (
    <View style={styles.fill}>
      <ReanimatedFlashList
        {...listProps}
        ref={listRef as never}
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={timeline.renderItem}
        viewabilityConfigCallbackPairs={viewabilityPairs}
        onEndReached={search.loadMore}
        onEndReachedThreshold={1}
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        ListFooterComponent={search.isFetchingMore ? <ActivityIndicator style={styles.footer} color={theme.colors.textTertiary} /> : null}
        contentContainerStyle={{ paddingBottom: bottomInset }}
      />
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
    </View>
  );
}

/** 视频 / 照片：两列瀑布流 */
function MediaTab({ searchTerm, bottomInset, active, media, onOpenViewer }: ElementTabProps & { media: 'videos' | 'photos' }) {
  const { theme } = useUnistyles();
  const listRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(listRef, active);
  const { width } = useWindowDimensions();
  const listProps = useMasonryListProps();
  const { search, items, openTile, impressionPairs, status } = useSearchPosts(
    { searchTerm, sortBy: 'popular', elementType: media === 'videos' ? 'videos' : 'images' },
    active,
    onOpenViewer,
  );
  const moveLongPress = useElementMoveLongPress({ attribution: SEARCH_CONTEXT, notInterested: true });
  const columnWidth = (width - DEFAULT_GRID_GAP * (DEFAULT_NUM_COLUMNS + 1)) / DEFAULT_NUM_COLUMNS;
  // m3230：随滚动往前落盘预取格子的缩略图（F11）
  const onViewableItemsChanged = useScrollAheadImagePrefetch(items, {
    enabled: active && items.length > 0,
    resetKey: searchTerm,
    getUri: tilePrefetchGetter,
    prefetch: prefetchDisk,
  });

  if (status === 'loading') return <MasonrySkeleton topInset={0} />;
  if (status === 'error') return <FeedErrorState topInset={0} onRetry={search.refresh} />;
  if (items.length === 0) return <EmptyResults titleKey="explore.searchElementsEmptyTitle" />;

  return (
    <View style={styles.fill}>
      <ReanimatedFlashList
        {...listProps}
        ref={listRef as never}
        data={items}
        masonry
        numColumns={DEFAULT_NUM_COLUMNS}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.tile}>
            <MasonryTile element={item} width={columnWidth} onPress={openTile} onLongPress={(el) => moveLongPress.onLongPressElement(el.id)} />
          </View>
        )}
        onEndReached={search.loadMore}
        onEndReachedThreshold={1}
        onViewableItemsChanged={onViewableItemsChanged}
        // 本版 2026-12-12：预取的可见回调不等 250ms（滑速才测得准，见 shared/scrollAheadPrefetch）
        viewabilityConfig={PREFETCH_VIEWABILITY_CONFIG}
        viewabilityConfigCallbackPairs={impressionPairs}
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        ListFooterComponent={search.isFetchingMore ? <ActivityIndicator style={styles.footer} color={theme.colors.textTertiary} /> : null}
        contentContainerStyle={{ paddingHorizontal: HALF_GAP, paddingTop: HALF_GAP, paddingBottom: bottomInset }}
      />
      <MoveToClusterSheet {...moveLongPress.sheetProps} />
    </View>
  );
}

/** 页面三态：还没有结果时按 loading / error 显示加载 / 出错，否则 ready（有结果时翻页失败保留内容） */
function listStatus(loading: boolean, error: unknown, count: number): 'loading' | 'error' | 'ready' {
  if (count > 0) return 'ready';
  if (loading) return 'loading';
  return error ? 'error' : 'ready';
}

function ProfilesTab({ searchTerm, bottomInset, active, onPress }: TabProps & { onPress: (userId: string) => void }) {
  const listRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(listRef, active);
  const { theme } = useUnistyles();
  // m3244 useExploreSearchProfiles（S4 迁 urql）
  const search = useExploreSearchProfiles({ searchTerm });
  const { users: items, loadMore, refresh: retry } = search;
  const status = listStatus(search.loading, search.error, items.length);
  const [followed, setFollowed] = useState<Record<string, boolean>>({});

  if (status === 'loading') return <LogoSpinner size={24} style={styles.footer} tintColor={theme.colors.textTertiary} />;
  if (status === 'error') return <FeedErrorState topInset={0} onRetry={retry} />;
  if (items.length === 0) return <EmptyResults titleKey="explore.searchProfilesEmptyTitle" />;

  return (
    <FlatList
      ref={listRef as never}
      data={items}
      keyExtractor={(u) => u.id}
      renderItem={({ item }) => {
        const connection: ProfileConnection = {
          id: item.id,
          name: item.name,
          username: item.username,
          avatar: item.avatar ?? null,
          isVerified: item.isVerified,
          isFollowed: !!followed[item.id],
          isPro: item.isPro,
        };
        return (
          <ConnectionListItem
            connection={connection}
            onPress={onPress}
            onToggleFollow={(c) => {
              // 关注要登录（2026-12-13 游客浏览）；登录后搜索结果按账号重取，再点一次
              if (!ensureSignedIn()) return;
              const next = !c.isFollowed;
              setFollowed((m) => ({ ...m, [c.id]: next }));
              repositories.profile.setFollowing(c.id, next).catch(() => setFollowed((m) => ({ ...m, [c.id]: !next })));
            }}
          />
        );
      }}
      onEndReached={loadMore}
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.md, paddingBottom: bottomInset }}
    />
  );
}

const styles = StyleSheet.create((theme) => ({
  fill: { flex: 1 },
  tile: { padding: HALF_GAP },
  footer: { marginVertical: theme.spacing.lg },
}));
