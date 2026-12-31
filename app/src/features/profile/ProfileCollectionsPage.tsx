/**
 * 关注页里的 Collections 标签（m3286 ClusterList）。
 * 原模块只给了容器样式（listContainer / searchContainer paddingHorizontal 16 + paddingVertical 16 /
 * listContent paddingHorizontal 16 / 空态居中），行样式没有截图取证，
 * 所以这里用已经实现过的合集网格（ProfileCollectionGrid）渲染，搜索框和m3286 一致。
 * 差异写在 29 号报告里。
 *
 * S4 子批 13 改正数据源：m3286 用的是 m3287 useFollowedClusters({ followerId: userId, skip: !userId, searchTerm })——
 * 列的是「这个人关注的合集」，搜索词经 useDebounce(400) 后交给服务端；之前本版误拿了这个人自己的合集、在本地按名称过滤。
 * 关注的合集不是自己的，网格不再出「新建合集」格子。
 */
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native-unistyles';

import { EmptyState } from '../../components/EmptyState';
import { SearchInput } from '../../components/SearchInput';
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';
import { useViewerId } from '@quirk/data/state/session';
import { useDebounce } from '@quirk/core/useDebounce';
import { useFollowedClusters } from '@quirk/data/queries/connectionsQueries';
import type { ProfileStackParamList } from '../../navigation/types';
import { ProfileCollectionGrid } from './ProfileGrids';

export function ProfileCollectionsPage({
  userId,
  active,
}: {
  userId: string | null;
  /** 是不是 pager 当前页（点顶栏回顶只认当前页） */
  active: boolean;
}) {
  // 点顶栏回顶（2026-12-19，state/scrollToTop）
  const listRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(listRef, active);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const navigation = useNavigation<NavigationProp<ProfileStackParamList>>();
  const [query, setQuery] = useState('');
  const viewerId = useViewerId();
  const followerId = userId ?? viewerId ?? null;
  const { debouncedValue: debouncedQuery } = useDebounce(query, 400);
  const followed = useFollowedClusters({ followerId, skip: !followerId, searchTerm: debouncedQuery });
  const filtered = followed.collections;
  const refreshing = followed.isPullingToRefresh;
  const refresh = followed.refresh;

  return (
    <View style={styles.listContainer}>
      <View style={styles.searchContainer}>
        <SearchInput value={query} onChangeText={setQuery} placeholder={t('profile.clusterSearchPlaceholder')} />
      </View>

      {filtered.length === 0 ? (
        <EmptyState description={t('profile.clusterSearchEmpty')} />
      ) : (
        // m3286 ClusterList 同样走 m2461 CustomRefreshControl
        <CustomRefreshControl isRefreshing={refreshing} onRefresh={refresh}>
          {({ onScroll }) => (
            <ProfileCollectionGrid
              listRef={listRef}
              headerHeight={0}
              bottomInset={insets.bottom}
              scrollHandler={onScroll}
              collections={filtered}
              onEndReached={followed.loadMore}
              isMyProfile={false}
              onCollectionPress={(collection) => navigation.navigate('UserClusterRoot', { clusterId: collection.id })}
              onCreatePress={() => {}}
            />
          )}
        </CustomRefreshControl>
      )}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  listContainer: {
    flex: 1,
    backgroundColor: theme.colors.surfacePage,
  },
  searchContainer: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    backgroundColor: theme.colors.surfacePage,
  },
}));
