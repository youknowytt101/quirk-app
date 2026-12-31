/**
 * 元素连接面板（KI-47，m2666 ElementConnectionsSheet）。元素页点底部操作栏左边圆钮打开（本版 2026-12-15；参考版点 metaRow 左侧保存者头像）
 * （m2660 handleConnectionsPress → safePresentSheetRef）。
 *
 * 参考版：Sheet.Root → Sheet.Content { scrollable、detents [0.72, 1]、full、style sheetContent flex 1 }，
 * 内容 = SwipeableTabView { tabs [clusters, profiles]、lazy false、maxVisibleTabs 2 }。
 * 2026-12-24 用户要求和评论面板一个容器、一套行为：同样的高度、后面不压暗、画面缩到面板上面接着放。
 * 滚长列表照旧先把面板展开到全屏（评论面板不展开）：原生面板只给一个列表补停靠时露不出的那段高，这里有两个列表，不展开会滑不到底。
 * 实现差异：标签顺序换成 [profiles, clusters]（用户要求，收藏者在左、默认打开）；
 * 人列表里作者固定第一个（服务端 browse.elementUsers 排序），名字后标「作者」（11-22 用户要求，参考版作者混在收藏者里）。
 * - 标签文案：common.clusterCount / common.profileCount（带数量）
 * - scene { flex 1、paddingHorizontal spacing.md }；listContainer { paddingTop spacing.md }；separator { height spacing.sm }
 * - Collections：m2678 ClusterListItem compact（封面 size.lg 圆角 sm、无封面 elevated 底；标题 + 「N elements · @owner」
 *   regular tertiary；右侧 Follow / Following 小按钮），点行进合集页；空态 profile.clusterSearchEmpty
 * - Profiles：m2680 ConnectionListItem compact，点行进主页；空态 profile.followersEmpty
 * 两个标签各自游标分页（onEndReached 续页）、m2461 下拉刷新、首屏 m2681 骨架；标签数用接口 total；
 * 合集 Follow 走 cluster.setFollowing（乐观 + toast）。实现差异：API 版接口未接（抛 not-supported，面板显示错误文案）。
 */
import { SHEET_HALF_DETENTS } from '../../theme/sheetHeights';
import { EmptyState, LoadErrorState } from '../../components/EmptyState';
import { ensureSignedIn } from '../../navigation/requireSignIn';
import { useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { AppSheet, type SheetPositionWorklet } from '../../components/AppSheet';
import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { HorizontalPager, type HorizontalPagerHandle } from '../../components/HorizontalPager';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { Skeleton } from '../../components/Skeleton';
import { repositories } from '@quirk/data';
import type { ElementConnectionCluster } from '@quirk/data/models/element';
import type { ProfileConnection } from '@quirk/data/models/profile';
import { useToastStore } from '../../state/toastStore';
import { ExpandingIconTabBar } from '../../components/ExpandingIconTabBar';
import { FolderIcon, UsersIcon } from '../../components/icons';
import { ACTION_CONTAINER_WIDTH_RATIO, ConnectionListItem } from '../shared/ConnectionListItem';
import { useElementConnectionsClusters, useElementConnectionsProfiles } from '@quirk/data/queries/elementConnectionsQueries';
import { gridThumbnailSource } from '@quirk/core/imageUrl';

type ClusterRow = ElementConnectionCluster;

function ClusterListItem({
  cluster,
  followed,
  onPress,
  onToggleFollow,
}: {
  cluster: ClusterRow;
  followed: boolean;
  onPress: () => void;
  onToggleFollow: () => void;
}) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  return (
    <View style={styles.clusterItem}>
      <CustomPressable accessibilityRole="button" accessibilityLabel={cluster.name} onPress={onPress} style={styles.clusterContent}>
        {cluster.cover ? (
          <Image source={gridThumbnailSource(cluster.cover)} style={styles.clusterImage} contentFit="cover" />
        ) : (
          <View style={styles.clusterImageFallback} />
        )}
        <View style={styles.clusterText}>
          <Text style={styles.clusterTitle} numberOfLines={1}>
            {cluster.name}
          </Text>
          <Text style={styles.clusterDescription} numberOfLines={1}>
            {`${t('cluster.elementCount', { count: cluster.elementCount })} · @${cluster.ownerUsername}`}
          </Text>
        </View>
      </CustomPressable>
      <View style={[styles.clusterAction, { width: width * ACTION_CONTAINER_WIDTH_RATIO }]}>
        <Button
          fullWidth
          size="small"
          variant={followed ? 'secondary' : 'primary'}
          text={followed ? t('common.following') : t('common.follow')}
          onPress={onToggleFollow}
        />
      </View>
    </View>
  );
}

/** 一个标签的分页状态（m2661 useElementConnectionsProfiles / Clusters：游标分页，total 给标签计数） */
type PagedState<T> = { items: T[]; cursor: string | null; total: number; status: 'loading' | 'ready' | 'error' };

type PagedConnections<T> = PagedState<T> & { refreshing: boolean; loadMore: () => void; refresh: () => unknown };

/**
 * S4 子批 21：把 urql 钩子（m2661）的结果换成列表组件要的形状：
 * 首屏加载中 → loading；出错且没有数据 → error；下拉刷新 → refreshing；标签计数用 meta.count
 */
function toPagedConnections<T>(q: {
  items: T[];
  totalCount: number;
  isLoadingInitial: boolean;
  isPullingToRefresh: boolean;
  hasNextPage: boolean;
  error?: unknown;
  loadMore: () => unknown;
  refresh: () => unknown;
}): PagedConnections<T> {
  const status: PagedState<T>['status'] = q.isLoadingInitial ? 'loading' : q.error != null && q.items.length === 0 ? 'error' : 'ready';
  return {
    items: q.items,
    cursor: null,
    total: q.totalCount,
    status,
    refreshing: q.isPullingToRefresh,
    loadMore: () => {
      if (q.hasNextPage) void q.loadMore();
    },
    refresh: q.refresh,
  };
}

const SKELETON_ROWS = 8;

/** m2681 ConnectionsSkeleton：8 行；头像 rounded-square size.lg、文字 14/70% + 12/50%、右侧 28×64 圆角 full */
function ConnectionsSkeleton() {
  const { theme } = useUnistyles();
  return (
    <View style={styles.skeletonWrapper}>
      {Array.from({ length: SKELETON_ROWS }, (_, i) => (
        <View key={i} style={styles.skeletonRow}>
          <Skeleton width={theme.size.lg} height={theme.size.lg} />
          <View style={styles.skeletonText}>
            <Skeleton width="70%" height={14} />
            <Skeleton width="50%" height={12} />
          </View>
          <Skeleton width={64} height={28} borderRadius={theme.borderRadius.full} />
        </View>
      ))}
    </View>
  );
}

function ConnectionsList<T extends { id: string }>({
  paged,
  emptyText,
  renderItem,
}: {
  paged: PagedConnections<T>;
  emptyText: string;
  renderItem: (item: T) => ReactElement;
}) {
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  if (paged.status === 'loading') return <ConnectionsSkeleton />;
  if (paged.status === 'error' && paged.items.length === 0) {
    return <LoadErrorState onRetry={() => void paged.refresh()} />;
  }
  return (
    <CustomRefreshControl isRefreshing={paged.refreshing} onRefresh={paged.refresh}>
      {({ onScroll, scrollEventThrottle }) => (
        <ReanimatedFlashList<T>
          data={paged.items}
          keyExtractor={(item) => item.id}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={scrollEventThrottle}
          onEndReached={paged.loadMore}
          onEndReachedThreshold={0.5}
          contentContainerStyle={{ paddingTop: theme.spacing.md, paddingBottom: insets.bottom + theme.spacing.md }}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListEmptyComponent={<EmptyState inline description={emptyText} />}
          renderItem={({ item }) => renderItem(item)}
        />
      )}
    </CustomRefreshControl>
  );
}

export function ElementConnectionsSheet({
  visible,
  elementId,
  ownerId,
  onClose,
  onProfilePress,
  onClusterPress,
  onSheetTop,
  onDidDismiss,
}: {
  visible: boolean;
  /** 同 CommentSheet：面板顶边位置（画面跟着缩） */
  onSheetTop?: SheetPositionWorklet;
  onDidDismiss?: () => void;
  elementId: string;
  /** 元素作者（服务端把作者排在第一个，这里给那一行打「作者」标签） */
  ownerId?: string;
  onClose: () => void;
  onProfilePress: (userId: string) => void;
  onClusterPress: (clusterId: string) => void;
}) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(0);
  const [followedProfiles, setFollowedProfiles] = useState<Record<string, boolean>>({});
  const [followedClusters, setFollowedClusters] = useState<Record<string, boolean>>({});
  const pagerX = useSharedValue(0);
  const pagerRef = useRef<HorizontalPagerHandle>(null);

  // m2661：面板打开才查（skip = !visible），两个标签各自分页 30
  const clusters = toPagedConnections(useElementConnectionsClusters({ elementId, skip: !visible }));
  const profiles = toPagedConnections(useElementConnectionsProfiles({ elementId, skip: !visible }));

  // 关注要登录（2026-12-13 游客浏览）；登录后不自动重做：关注状态按账号视角重新取（自己、已关注、拉黑关系都可能变了），由用户再点
  const toggleProfile = (connection: ProfileConnection) => {
    if (!ensureSignedIn()) return;
    const next = !(followedProfiles[connection.id] ?? connection.isFollowed);
    setFollowedProfiles((m) => ({ ...m, [connection.id]: next }));
    repositories.profile.setFollowing(connection.id, next).catch(() => {
      setFollowedProfiles((m) => ({ ...m, [connection.id]: !next }));
      useToastStore.getState().showError({ text: t(next ? 'toast.followFailed' : 'toast.unfollowFailed') });
    });
  };

  // m2678 ClusterListItem 关注：乐观切换，成功 toast，失败回滚 + 错误 toast
  const toggleCluster = (cluster: ElementConnectionCluster) => {
    if (!ensureSignedIn()) return;
    const next = !(followedClusters[cluster.id] ?? cluster.isFollowed ?? false);
    setFollowedClusters((m) => ({ ...m, [cluster.id]: next }));
    repositories.cluster
      .setFollowing(cluster.id, next)
      .then(() => {
        useToastStore.getState().showSuccess({ text: t(next ? 'toast.clusterFollowed' : 'toast.clusterUnfollowed') });
      })
      .catch(() => {
        setFollowedClusters((m) => ({ ...m, [cluster.id]: !next }));
        useToastStore.getState().showError({ text: t(next ? 'toast.clusterFollowFailed' : 'toast.clusterUnfollowFailed') });
      });
  };

  // 实现差异（11-22 用户要求）：收藏者标签放左边、默认打开；参考版 [clusters, profiles]
  const tabs = [
    { key: 'profiles', title: t('common.profileCount', { count: profiles.total }), Icon: UsersIcon },
    { key: 'clusters', title: t('common.clusterCount', { count: clusters.total }), Icon: FolderIcon },
  ];

  const goToPage = (index: number) => {
    pagerRef.current?.goToPage(index);
    setActiveIndex(index);
  };

  return (
    <AppSheet
      visible={visible}
      onClose={onClose}
      detents={SHEET_HALF_DETENTS}
      dimmed={false}
      scrollable
      bottomInset={false}
      onPositionWorklet={onSheetTop}
      onDidDismiss={onDidDismiss}
    >
      <ExpandingIconTabBar
        tabs={tabs}
        pagerX={pagerX}
        layoutWidth={width}
        activeIndex={activeIndex}
        onTabPress={goToPage}
        testIDPrefix="elementConnections.tab"
      />
      <View style={styles.pager}>
        <HorizontalPager
          ref={pagerRef}
          pageCount={tabs.length}
          pagerX={pagerX}
          lazy={false}
          onIndexChange={setActiveIndex}
          renderPage={(index) => (
            <View style={styles.scene}>
              {index === 1 ? (
                <ConnectionsList
                  paged={clusters}
                  emptyText={t('profile.clusterSearchEmpty')}
                  renderItem={(item) => (
                    <ClusterListItem
                      cluster={item}
                      followed={followedClusters[item.id] ?? item.isFollowed ?? false}
                      onPress={() => onClusterPress(item.id)}
                      onToggleFollow={() => toggleCluster(item)}
                    />
                  )}
                />
              ) : (
                <ConnectionsList
                  paged={profiles}
                  emptyText={t('profile.followersEmpty')}
                  renderItem={(item) => (
                    <ConnectionListItem
                      compact
                      badge={item.id === ownerId ? t('element.authorBadge') : undefined}
                      connection={{ ...item, isFollowed: followedProfiles[item.id] ?? item.isFollowed }}
                      onPress={onProfilePress}
                      onToggleFollow={toggleProfile}
                    />
                  )}
                />
              )}
            </View>
          )}
        />
      </View>
    </AppSheet>
  );
}

const styles = StyleSheet.create((theme) => ({
  pager: {
    flex: 1,
  },
  scene: {
    flex: 1,
    paddingHorizontal: theme.spacing.md,
  },
  separator: {
    height: theme.spacing.sm,
  },
  // m2681：wrapper gap md（上 md 同 listContainer），行 gap sm，文字块 gap xs
  skeletonWrapper: {
    gap: theme.spacing.md,
    paddingTop: theme.spacing.md,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  skeletonText: {
    flex: 1,
    gap: theme.spacing.xs,
  },
  clusterItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  clusterContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    flex: 1,
    minWidth: 0,
  },
  clusterImage: {
    width: theme.size.lg,
    height: theme.size.lg,
    borderRadius: theme.borderRadius.sm,
  },
  clusterImageFallback: {
    width: theme.size.lg,
    height: theme.size.lg,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.surfaceCard,
  },
  clusterText: {
    flex: 1,
    minWidth: 0,
  },
  clusterTitle: {
    ...theme.typography.subtext1Medium,
    color: theme.colors.textPrimary,
  },
  clusterDescription: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
  },
  clusterAction: {
    alignItems: 'flex-end',
  },
}));
