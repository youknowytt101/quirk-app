/**
 * 关注者 / 正在关注 / 合集页（m3285 ProfileConnectionsScreen，路由 Routes.PROFILE_CONNECTIONS）。
 *
 * 结构（原模块）：
 * - container：flex 1、底色 colors.surfacePage
 * - ScreenHeader（m2250）：root zIndex 110 + 底色 background；内容行高 HEADER_CONTENT_HEIGHT 64、
 *   左右 HEADER_HORIZONTAL_INSET 16，左边一个 HEADER_CONTROL_SIZE 40 的返回按钮
 * - SwipeableTabView：三个标签（N Followers / N Following / N Collections），maxVisibleTabs 3、
 *   swipeEnabled，本版用全应用统一的 ExpandingIconTabBar+ HorizontalPager
 * - 每页：Followers / Following 是 ConnectionsList（m3289），Collections 是合集列表（m3286）
 */
import { ensureSignedIn } from '../../navigation/requireSignIn';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, useWindowDimensions } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { HorizontalPager, type HorizontalPagerHandle } from '../../components/HorizontalPager';
import { HeaderIconButton } from '../../components/HeaderIconButton';
import { ScrollToTopLayer } from '../../components/ScrollToTopLayer';
import { ChevronLeftIcon } from '../../components/icons/AppIcons';
import { useViewerId } from '@quirk/data/state/session';
import { useToastStore } from '../../state/toastStore';
import { useDebounce } from '@quirk/core/useDebounce';
import { useFollowers, useFollowing } from '@quirk/data/queries/connectionsQueries';
import { useProfile } from '@quirk/data/queries/useProfile';
import { repositories } from '@quirk/data';
import type { ProfileConnection } from '@quirk/data/models/profile';
import { HEADER_CONTENT_HEIGHT, HEADER_CONTROL_SIZE, HEADER_HORIZONTAL_INSET } from '../../theme/barConstants';
import { ExpandingIconTabBar } from '../../components/ExpandingIconTabBar';
import { FolderIcon, UsersIcon } from '../../components/icons';
import { AddUserIcon } from '../../components/icons/SvgIcons';
import { ConnectionsList } from './ConnectionsList';
import { ProfileCollectionsPage } from './ProfileCollectionsPage';

type Props = {
  route?: { params?: { userId?: string; initialTab?: 'followers' | 'following' } };
  navigation: { goBack: () => void; navigate: (route: string, params?: object) => void };
};

export function ProfileConnectionsScreen({ route, navigation }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const userId = route?.params?.userId ?? null;
  const initialIndex = route?.params?.initialTab === 'following' ? 1 : 0;

  // m3285 useConnectionTabs：useGetUserProfileQuery cache-and-network 取三个标签计数（S4 子批 16 经 useProfile）
  const { profile } = useProfile({ userId });
  const [query, setQuery] = useState('');
  // S4：关注者 / 正在关注经 urql 分页（m3288 → m3040 useFollowers / m3290 useFollowing，搜索词 useDebounce 400）。
  // 参考版两个标签各有自己的搜索框；本版两个标签共用一个搜索词（之前就是这样），这里不改
  const viewerId = useViewerId();
  const ownerId = userId ?? viewerId ?? null;
  const { debouncedValue: debouncedQuery } = useDebounce(query, 400);
  const followersQuery = useFollowers({ userId: ownerId, skip: !ownerId, searchTerm: debouncedQuery });
  const followingQuery = useFollowing({ userId: ownerId, skip: !ownerId, searchTerm: debouncedQuery });
  // 行内关注 / 取关的乐观值（成功后保留到下次列表刷新；失败退回）
  const [followOverrides, setFollowOverrides] = useState<Record<string, boolean>>({});
  const applyOverrides = (list: ProfileConnection[]) =>
    list.map((item) => (item.id in followOverrides ? { ...item, isFollowed: followOverrides[item.id] } : item));
  const followers = applyOverrides(followersQuery.connections);
  const following = applyOverrides(followingQuery.connections);
  const loading = followersQuery.isLoadingInitial || followingQuery.isLoadingInitial;
  const [activeIndex, setActiveIndex] = useState(initialIndex);

  const pagerX = useSharedValue(initialIndex * width);
  const pagerRef = useRef<HorizontalPagerHandle>(null);

  // 列表出错时提示（之前 Promise.all 失败也是这一句）
  const listError = followersQuery.error ?? followingQuery.error;
  useEffect(() => {
    if (listError) useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
  }, [listError, t]);

  const toggleFollow = (connection: ProfileConnection) => {
    // 关注要登录（2026-12-13 游客浏览）；登录后不自动重做：关注状态按账号视角重新取（自己、已关注、拉黑关系都可能变了），由用户再点
    if (!ensureSignedIn()) return;
    const next = !connection.isFollowed;
    setFollowOverrides((current) => ({ ...current, [connection.id]: next }));
    repositories.profile.setFollowing(connection.id, next).catch(() => {
      setFollowOverrides((current) => ({ ...current, [connection.id]: !next }));
      useToastStore.getState().showError({ text: t(next ? 'toast.followFailed' : 'toast.unfollowFailed') });
    });
  };

  const openProfile = (id: string) => navigation.navigate('ProfileRoot', { userId: id });

  const tabs = [
    { key: 'followers', title: `${profile?.followerCount ?? 0} ${t('profile.followers')}`, Icon: UsersIcon },
    { key: 'following', title: `${profile?.followingCount ?? 0} ${t('profile.following')}`, Icon: AddUserIcon },
    // m3285：statistics.numberOfFollowedClusters（之前误用了自己的合集数）
    { key: 'collections', title: `${profile?.followedClusterCount ?? 0} ${t('common.clusters')}`, Icon: FolderIcon },
  ];

  const goToPage = (index: number) => {
    pagerRef.current?.goToPage(index);
    setActiveIndex(index);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <View style={styles.headerContent}>
          {/* 按钮以外的地方点了回顶（2026-12-19，state/scrollToTop），垫在最下层 */}
          <ScrollToTopLayer />
          <HeaderIconButton
            Icon={<ChevronLeftIcon size={24} color={theme.colors.textPrimary} />}
            onPress={navigation.goBack}
            accessibilityLabel={t('common.back')}
          />
        </View>
      </View>

      <ExpandingIconTabBar tabs={tabs} pagerX={pagerX} layoutWidth={width} activeIndex={activeIndex} onTabPress={goToPage} testIDPrefix="connections.tab" />

      <View style={styles.pagerContainer}>
        <HorizontalPager
          ref={pagerRef}
          pageCount={tabs.length}
          pagerX={pagerX}
          initialPage={initialIndex}
          onIndexChange={setActiveIndex}
          renderPage={(index, selected) => (
            <View style={styles.pageContainer}>
              {index === 2 ? (
                <ProfileCollectionsPage userId={userId} active={selected} />
              ) : (
                <ConnectionsList
                  connections={index === 0 ? followers : following}
                  loading={loading}
                  query={query}
                  onQueryChange={setQuery}
                  emptyText={index === 0 ? t('profile.followersEmpty') : t('profile.followingEmpty')}
                  onItemPress={openProfile}
                  onToggleFollow={toggleFollow}
                  onEndReached={index === 0 ? followersQuery.loadMore : followingQuery.loadMore}
                  refreshing={index === 0 ? followersQuery.isPullingToRefresh : followingQuery.isPullingToRefresh}
                  onRefresh={index === 0 ? followersQuery.refresh : followingQuery.refresh}
                  active={selected}
                />
              )}
            </View>
          )}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfacePage,
  },
  // m2250 ScreenHeader
  header: {
    zIndex: 110,
    backgroundColor: theme.colors.surfacePage,
  },
  headerContent: {
    height: HEADER_CONTENT_HEIGHT,
    paddingHorizontal: HEADER_HORIZONTAL_INSET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.xxs,
  },
  pagerContainer: {
    flex: 1,
  },
  pageContainer: {
    flex: 1,
  },
}));

export const CONNECTIONS_HEADER_CONTROL_SIZE = HEADER_CONTROL_SIZE;
