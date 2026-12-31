/**
 * 活动页（m3390 ActivityScreen + m3395 ActivityGroupHeader + m3397 ActivityRow）。
 *
 * - container：flex 1、底色 colors.surfacePage
 * - 页头：通用 ScreenHeader（m2250），标题 "Activity"
 * - 两个标签 All / Follows，各占半屏（设计参考 `[0,304][540,438]` / `[540,304][1080,438]`，
 *   高 50，即m1748 LARGE_TAB_BAR_HEIGHT），本版用全应用统一的 ExpandingIconTabBar+ HorizontalPager，
 *   能左右滑
 * - 分组标题（m3395）：paddingTop 20、paddingBottom 12，文字 typography.subtext1 primary
 * - 行（m3397）：row、居中、space-between；左边 main（row、gap 8、flex 1）里
 *   leading 40×40 的头像 + content（flex 1）；右边 actionContainer 宽 = 屏宽 × 0.26
 * - 数据（m3428 useActivityFeed）：游标分页每页 40，列表到底（阈值 0.5）加载下一页；
 *   列表外包 CustomRefreshControl 下拉刷新（m3391 / m3427）。All 按时间分组（grouped），末尾追加推荐关注
 *   （m3391 appendSocialSuggestions，追加在已加载数据之后）；Follows 不分组（m3427 grouped: false），列表顶部多 spacing.lg。
 * - 列表样式（m3420 activityTabStyles）：左右 spacing.md；底部 insets.bottom + spacing.xxxl；
 *   加载中 3 行 UserActivitySkeleton（m2956，行距 spacing.lg）。
 * - 聚焦时全部标记已读（m3390 useFocusEffect → MarkAllActivitiesAsRead），成功后清首页闪电按钮蓝点（useActivityStore.setHasUnread）。
 */
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { elementViewerRouteParams, openElementViewer } from '../../navigation/openElementViewer';
import { GatedElementImage } from '../shared/tiles/GatedElementImage';
import { useTranslation } from 'react-i18next';
import { Text, View, useWindowDimensions } from 'react-native';
import Animated, { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { HorizontalPager, type HorizontalPagerHandle } from '../../components/HorizontalPager';
import { ScreenHeader } from '../../components/ScreenHeader';
import { VerifiedBadgeIcon } from '../../components/icons/AppIcons';
import { LoadErrorState } from '../../components/EmptyState';
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { Skeleton } from '../../components/Skeleton';
import { useActivityUnreadStore } from '@quirk/data/state/activityUnreadStore';
import { useToastStore } from '../../state/toastStore';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';
import { repositories } from '@quirk/data';
import { groupActivities, type ActivityGroupKey, type ActivityItem, type ActivityTabKey, type ActivityText } from '@quirk/data/models/activity';
import type { TFunction } from 'i18next';
import { Image } from 'expo-image';
import { Logo } from '../../components/icons/Logo';
import { ExpandingIconTabBar } from '../../components/ExpandingIconTabBar';
import { UsersIcon } from '../../components/icons';
import { BellIcon } from '../../components/icons/SvgIcons';
import { getBarReservedSpace } from '../../theme/barConstants';

/** m3397 actionContainer：屏宽的 26% */
const ACTION_CONTAINER_WIDTH_RATIO = 0.26;
const TABS: ActivityTabKey[] = ['all', 'follows'];

type TabFeed = {
  items: ActivityItem[];
  nextCursor: string | null;
  status: 'loading' | 'ready' | 'error';
  refreshing: boolean;
  loadingMore: boolean;
};
const EMPTY_FEED: TabFeed = { items: [], nextCursor: null, status: 'loading', refreshing: false, loadingMore: false };

type Row = { type: 'header'; key: ActivityGroupKey } | { type: 'item'; item: ActivityItem };

const AnimatedFlatList = Animated.FlatList;

type Props = {
  navigation: { goBack: () => void; navigate: (route: string, params?: object) => void };
  route?: { params?: { initialTab?: string } };
};

/**
 * m3390 t2：`tabs.findIndex(tab => tab.key === route.params?.initialTab)` 定初始页。
 * 找不到时原 getActivityTabIndex 的函数体没静态分析出来，这里按 0（All）处理 —— 待确认。
 * 本版目前没有参考版第三个 Suggestions 标签（m3390 useActivityTabs：活动总数 ≥ 5 才出现），
 * 所以首页通讯录卡片带 initialTab 'suggestions' 进来时落在 All（推荐关注追加在 All 末尾）。
 */
function getActivityTabIndex(initialTab: string | undefined): number {
  const index = TABS.findIndex((key) => key === initialTab);
  return index === -1 ? 0 : index;
}

export function ActivityScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [initialIndex] = useState(() => getActivityTabIndex(route?.params?.initialTab));

  const [feeds, setFeeds] = useState<Record<ActivityTabKey, TabFeed>>({ all: EMPTY_FEED, follows: EMPTY_FEED });
  const [suggestions, setSuggestions] = useState<ActivityItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [reloadKey, setReloadKey] = useState(0);

  const pagerX = useSharedValue(initialIndex * width);
  const pagerRef = useRef<HorizontalPagerHandle>(null);
  const loadingMoreRef = useRef<Record<ActivityTabKey, boolean>>({ all: false, follows: false });

  const patchFeed = (tab: ActivityTabKey, patch: Partial<TabFeed>) => setFeeds((prev) => ({ ...prev, [tab]: { ...prev[tab], ...patch } }));

  const loadFirstPage = useCallback(async (tab: ActivityTabKey) => {
    const page = await repositories.activity.getActivityPage(tab, null);
    setFeeds((prev) => ({
      ...prev,
      [tab]: { ...prev[tab], items: page.items, nextCursor: page.nextCursor, status: 'ready' },
    }));
  }, []);

  useEffect(() => {
    let active = true;
    setFeeds({ all: EMPTY_FEED, follows: EMPTY_FEED });
    for (const tab of TABS) {
      loadFirstPage(tab).catch(() => {
        if (active) patchFeed(tab, { status: 'error' });
      });
    }
    // 推荐关注失败不影响列表（m3391 useFollowSuggestions 独立查询）
    repositories.activity
      .getFollowSuggestions()
      .then((list) => {
        if (active) setSuggestions(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [loadFirstPage, reloadKey]);

  // m3390 t3：聚焦时 MarkAllActivitiesAsRead，成功后 setHasUnread(false)
  useFocusEffect(
    useCallback(() => {
      repositories.activity
        .markAllRead()
        .then(() => useActivityUnreadStore.getState().setHasUnread(false))
        .catch(() => {});
    }, []),
  );

  const refresh = (tab: ActivityTabKey) => {
    patchFeed(tab, { refreshing: true });
    const jobs: Promise<unknown>[] = [loadFirstPage(tab)];
    if (tab === 'all') jobs.push(repositories.activity.getFollowSuggestions().then(setSuggestions));
    Promise.all(jobs)
      .catch(() => useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') }))
      .finally(() => patchFeed(tab, { refreshing: false }));
  };

  const loadMore = (tab: ActivityTabKey) => {
    const feed = feeds[tab];
    if (feed.status !== 'ready' || feed.nextCursor == null || loadingMoreRef.current[tab]) return;
    loadingMoreRef.current[tab] = true;
    patchFeed(tab, { loadingMore: true });
    repositories.activity
      .getActivityPage(tab, feed.nextCursor)
      .then((page) =>
        setFeeds((prev) => {
          const seen = new Set(prev[tab].items.map((a) => a.id));
          return {
            ...prev,
            [tab]: {
              ...prev[tab],
              items: [...prev[tab].items, ...page.items.filter((a) => !seen.has(a.id))],
              nextCursor: page.nextCursor,
            },
          };
        }),
      )
      .catch(() => {})
      .finally(() => {
        loadingMoreRef.current[tab] = false;
        patchFeed(tab, { loadingMore: false });
      });
  };

  const mapAllItems = (fn: (entry: ActivityItem) => ActivityItem) => {
    setFeeds((prev) => ({
      all: { ...prev.all, items: prev.all.items.map(fn) },
      follows: { ...prev.follows, items: prev.follows.items.map(fn) },
    }));
    setSuggestions((prev) => prev.map(fn));
  };

  const toggleFollow = (item: ActivityItem) => {
    const next = !item.isFollowed;
    const apply = (value: boolean) => mapAllItems((entry) => (entry.userId === item.userId ? { ...entry, isFollowed: value } : entry));
    apply(next);
    repositories.activity.setFollowing(item.userId, next).catch(() => {
      apply(!next);
      useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
    });
  };

  // m3429 pressTarget：user → 主页，cluster → 合集，none → 不动
  // （参考版的协作邀请行 Accept / 进 AcceptInvite 随协作者功能删除，2026-11-18 用户要求）
  const pressItem = (item: ActivityItem) => {
    if (item.pressTarget === 'cluster' && item.clusterId) navigation.navigate('UserClusterRoot', { clusterId: item.clusterId });
    else if (item.pressTarget === 'element' && item.elementId)
      openElementViewer({ id: item.elementId }, (params) =>
        navigation.navigate('ElementsViewer', { ...elementViewerRouteParams(params), ...(item.openComments ? { openComments: true } : null) }),
      );
    else if (item.pressTarget === 'credits') navigation.navigate('Credits');
    else if (item.pressTarget === 'user' && item.userId) navigation.navigate('Profile', { userId: item.userId });
  };

  const tabs = [
    { key: 'all', title: t('activity.all'), Icon: BellIcon },
    { key: 'follows', title: t('activity.follows'), Icon: UsersIcon },
  ];

  const goToPage = (index: number) => {
    pagerRef.current?.goToPage(index);
    setActiveIndex(index);
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title={t('activity.title')} onBack={navigation.goBack} backLabel={t('common.back')} />

      <ExpandingIconTabBar tabs={tabs} pagerX={pagerX} layoutWidth={width} activeIndex={activeIndex} onTabPress={goToPage} testIDPrefix="activity.tab" />

      <View style={styles.pagerContainer}>
        <HorizontalPager
          ref={pagerRef}
          pageCount={TABS.length}
          initialPage={initialIndex}
          pagerX={pagerX}
          onIndexChange={setActiveIndex}
          renderPage={(index, selected) => {
            const tab = TABS[index];
            const feed = feeds[tab];
            return feed.status === 'error' ? (
              <LoadErrorState onRetry={() => setReloadKey((k) => k + 1)} />
            ) : feed.status === 'loading' ? (
              <ActivitySkeleton />
            ) : (
              <ActivityList
                tab={tab}
                items={feed.items}
                suggestions={tab === 'all' ? suggestions : []}
                active={selected}
                refreshing={feed.refreshing}
                onRefresh={() => refresh(tab)}
                onEndReached={() => loadMore(tab)}
                onItemPress={pressItem}
                onToggleFollow={toggleFollow}
              />
            );
          }}
        />
      </View>
    </View>
  );
}

/** m2956 UserActivitySkeleton（activity-follow 变体）× 3，行距 spacing.lg（m3420 skeletonRowSpacing） */
function ActivitySkeleton() {
  const { theme } = useUnistyles();
  return (
    <View style={styles.loadingContainer}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.skeletonRow, i > 0 ? { marginTop: theme.spacing.lg } : null]}>
          <Skeleton variant="circular" width={40} height={40} />
          <View style={styles.skeletonText}>
            <Skeleton width="60%" height={16} borderRadius={theme.borderRadius.xxs} />
            <Skeleton width="45%" height={12} borderRadius={theme.borderRadius.xxs} style={{ marginTop: theme.spacing.xs }} />
          </View>
        </View>
      ))}
    </View>
  );
}

function ActivityList({
  tab,
  active,
  items,
  suggestions,
  refreshing,
  onRefresh,
  onEndReached,
  onItemPress,
  onToggleFollow,
}: {
  tab: ActivityTabKey;
  /** 是不是 pager 当前页（点顶栏回顶只认当前页的列表） */
  active: boolean;
  items: ActivityItem[];
  suggestions: ActivityItem[];
  refreshing: boolean;
  onRefresh: () => void;
  onEndReached: () => void;
  onItemPress: (item: ActivityItem) => void;
  onToggleFollow: (item: ActivityItem) => void;
}) {
  const insets = useSafeAreaInsets();
  const { theme } = useUnistyles();
  const { t } = useTranslation();
  // 点顶栏回顶（state/scrollToTop）
  const listRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(listRef, active);

  // m3428 buildActivityListData：All 分组（组头 + 行），Follows 平铺；All 末尾追加推荐关注（m3391 appendSocialSuggestions）
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    if (tab === 'all') {
      for (const group of groupActivities(items)) {
        out.push({ type: 'header', key: group.key });
        for (const item of group.items) out.push({ type: 'item', item });
      }
      if (suggestions.length > 0) {
        out.push({ type: 'header', key: 'suggestions' });
        for (const item of suggestions) out.push({ type: 'item', item });
      }
    } else {
      for (const item of items) out.push({ type: 'item', item });
    }
    return out;
  }, [tab, items, suggestions]);

  return (
    <CustomRefreshControl isRefreshing={refreshing} onRefresh={onRefresh}>
      {({ onScroll, scrollEventThrottle }) => (
        <AnimatedFlatList
          ref={listRef as never}
          data={rows}
          keyExtractor={(row: Row) => (row.type === 'header' ? `group-${row.key}` : `item-${row.item.id}`)}
          onScroll={onScroll}
          scrollEventThrottle={scrollEventThrottle}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.5}
          showsVerticalScrollIndicator={false}
          style={styles.list}
          contentContainerStyle={{
            paddingHorizontal: theme.spacing.md,
            paddingTop: tab === 'follows' ? theme.spacing.lg : 0,
            paddingBottom: Math.max(insets.bottom + theme.spacing.xxxl, getBarReservedSpace(insets.bottom)),
          }}
          renderItem={({ item: row }: { item: Row }) =>
            row.type === 'header' ? (
              <View style={styles.groupHeader}>
                <Text style={styles.groupLabel}>{t(`activity.${row.key}`)}</Text>
              </View>
            ) : (
              <ActivityRow item={row.item} onPress={onItemPress} onToggleFollow={onToggleFollow} />
            )
          }
        />
      )}
    </CustomRefreshControl>
  );
}

const tr = (t: TFunction, text: ActivityText): string => t(text.key, text.params ?? {});

/** m3396 ActivityItemDescription：有分段时 leading + 加粗 emphasis + trailing */
function ActivityDescription({ item }: { item: ActivityItem }) {
  const { t } = useTranslation();
  if (item.descriptionText) {
    return (
      <Text style={styles.description} numberOfLines={1}>
        {item.descriptionText}
      </Text>
    );
  }
  const seg = item.descriptionSegments;
  if (!seg) {
    return (
      <Text style={styles.description} numberOfLines={1}>
        {tr(t, item.description)}
      </Text>
    );
  }
  return (
    <Text style={styles.description} numberOfLines={1}>
      {tr(t, seg.leading)}
      <Text style={styles.emphasis}>{typeof seg.emphasis === 'string' ? seg.emphasis : tr(t, seg.emphasis)}</Text>
      {seg.trailing ? tr(t, seg.trailing) : null}
    </Text>
  );
}

/** m3397 ActivityRowAvatarStack：40×40 里两个 small 头像，前一个左上、带 2px 背景色描边 */
function ActivityLeading({ item }: { item: ActivityItem }) {
  if (item.kind === 'system') {
    return (
      <View style={styles.leading}>
        <View style={styles.systemIcon}>
          <Logo />
        </View>
      </View>
    );
  }
  if (item.secondaryAvatar !== undefined) {
    return (
      <View style={styles.avatarStack}>
        <View style={styles.avatarStackBack}>
          <Avatar source={item.secondaryAvatar} size="small" seed={item.secondaryUserId} />
        </View>
        <View style={styles.avatarStackFront}>
          <Avatar source={item.avatar} size="small" seed={item.userId} />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.leading}>
      <Avatar source={item.avatar} size="small" seed={item.userId} />
    </View>
  );
}

/** m3397 ActivityRow */
function ActivityRow({
  item,
  onPress,
  onToggleFollow,
}: {
  item: ActivityItem;
  onPress: (item: ActivityItem) => void;
  onToggleFollow: (item: ActivityItem) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { width } = useWindowDimensions();
  const title = item.title ? tr(t, item.title) : item.username;

  let trailing: React.ReactNode = null;
  if (item.action) {
    trailing = (
      <View style={[styles.actionContainer, { width: width * ACTION_CONTAINER_WIDTH_RATIO }]}>
        <Button
          fullWidth
          size="small"
          variant={item.isFollowed ? 'secondary' : 'primary'}
          text={item.isFollowed ? t('common.following') : item.action === 'followBack' ? t('activity.followBack') : t('common.follow')}
          onPress={() => onToggleFollow(item)}
        />
      </View>
    );
  } else if (item.preview) {
    // m3397 ActivityRowThumbnail / ThumbnailFallback：size.lg 方形、圆角 borderRadius.sm，没图时 elevated 底
    // 本版：元素的缩略图用 GatedElementImage 画（11-21 起不再按看图权限模糊）；合集封面照常画
    trailing =
      item.preview.image && item.elementId ? (
        <GatedElementImage elementId={item.elementId} source={item.preview.image} style={styles.thumbnail} />
      ) : item.preview.image ? (
        <Image source={item.preview.image} style={styles.thumbnail} contentFit="cover" />
      ) : (
        <View style={[styles.thumbnail, styles.thumbnailFallback]} />
      );
  }

  return (
    <View style={styles.rowContainer}>
      <CustomPressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${tr(t, item.description)}`}
        onPress={() => onPress(item)}
        disabled={item.pressTarget === 'none'}
        style={styles.rowMain}
      >
        <ActivityLeading item={item} />
        <View style={styles.rowContent}>
          <View style={styles.titleContent}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            {item.isVerified ? <VerifiedBadgeIcon size={16} color={theme.colors.textTertiary} /> : null}
            {item.timeAgo ? <Text style={styles.description}> · {item.timeAgo}</Text> : null}
          </View>
          <ActivityDescription item={item} />
        </View>
      </CustomPressable>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  // m3420 activityTabStyles.loadingContainer
  loadingContainer: { flex: 1, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.md },
  // m2956 root / textGroup
  skeletonRow: { flexDirection: 'row', alignItems: 'center', paddingBottom: theme.spacing.sm },
  skeletonText: { flex: 1, marginLeft: theme.spacing.sm },
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfacePage,
  },
  pagerContainer: {
    flex: 1,
  },
  list: {
    flex: 1,
  },
  // m3395 ActivityGroupHeader
  groupHeader: {
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.sm,
  },
  groupLabel: {
    ...theme.typography.subtext1,
    color: theme.colors.textPrimary,
  },
  // m3397 ActivityRow
  rowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: theme.spacing.md,
  },
  rowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    flex: 1,
    minWidth: 0,
  },
  leading: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 40,
  },
  rowContent: {
    flex: 1,
    minWidth: 0,
  },
  titleContent: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
    flexShrink: 1,
    gap: theme.spacing.xxs,
  },
  title: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
  },
  description: {
    ...theme.typography.body,
    color: theme.colors.textTertiary,
  },
  actionContainer: {
    alignItems: 'flex-end',
    marginLeft: theme.spacing.sm,
  },
  emphasis: {
    ...theme.typography.bodyBold,
    color: theme.colors.textPrimary,
  },
  thumbnail: {
    width: theme.size.lg,
    height: theme.size.lg,
    borderRadius: theme.borderRadius.sm,
    marginLeft: theme.spacing.sm,
  },
  thumbnailFallback: { backgroundColor: theme.colors.surfaceCard },
  systemIcon: {
    width: 32,
    height: 32,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // m3397 avatarStack：position relative、宽高 size.lg
  avatarStack: { position: 'relative', width: theme.size.lg, height: theme.size.lg },
  avatarStackBack: { position: 'absolute', right: 0, bottom: 0 },
  avatarStackFront: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: theme.borderRadius.full,
    borderWidth: 2,
    borderColor: theme.colors.surfacePage,
  },
}));
