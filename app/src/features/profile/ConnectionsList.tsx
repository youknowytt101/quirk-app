/**
 * 关注者 / 正在关注页的内容（m3289 ConnectionsList）。
 * - listContainer：flex 1、底色 colors.surfacePage
 * - searchContainer：paddingHorizontal 16、paddingVertical 16
 *   里面是搜索框（m2179 SearchInput，抽成 components/SearchInput：高 52、底色 colors.surfaceCard、圆角 full、
 *   paddingLeft 12 / paddingRight 16、左侧放大镜 24）
 * - listContent：paddingHorizontal 16、paddingBottom = 底部安全区 + 24
 * - 空态：居中、padding 16，文字 typography.body tertiary
 * - 本版：列表可下拉刷新（CustomRefreshControl，2026-12-19 用户要求各页下拉刷新统一），点顶栏回顶（state/scrollToTop，active = pager 当前页）
 */
import { useRef } from 'react';
import { LogoSpinner } from '../../components/LogoSpinner';
import { EmptyState } from '../../components/EmptyState';
import { CustomRefreshControl } from '../../components/CustomRefreshControl';
import { ReanimatedFlashList } from '../../components/ReanimatedFlashList';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { SearchInput } from '../../components/SearchInput';
import type { ProfileConnection } from '@quirk/data/models/profile';
import { ConnectionListItem } from '../shared/ConnectionListItem';

/** m3289 listContent 的底部留白 */
const LIST_BOTTOM_INSET = 24;

export function ConnectionsList({
  connections,
  loading,
  query,
  onQueryChange,
  emptyText,
  onItemPress,
  onToggleFollow,
  onEndReached,
  refreshing,
  onRefresh,
  active,
}: {
  connections: ProfileConnection[];
  loading: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  emptyText: string;
  onItemPress: (userId: string) => void;
  onToggleFollow: (connection: ProfileConnection) => void;
  /** 到底翻页（S4：m3040 / m3290 经 m2614 分页 20） */
  onEndReached?: () => void;
  /** 下拉刷新中 */
  refreshing: boolean;
  onRefresh: () => void;
  /** 是不是 pager 当前页 */
  active: boolean;
}) {
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const listRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(listRef, active);

  return (
    <View style={styles.listContainer}>
      <View style={styles.searchContainer}>
        <SearchInput value={query} onChangeText={onQueryChange} />
      </View>

      {loading ? (
        <View style={styles.footerLoader}>
          <LogoSpinner size={24} tintColor={theme.colors.textTertiary} />
        </View>
      ) : connections.length === 0 ? (
        <EmptyState description={emptyText} />
      ) : (
        <CustomRefreshControl isRefreshing={refreshing} onRefresh={onRefresh}>
          {({ onScroll, scrollEventThrottle }) => (
            <ReanimatedFlashList
              ref={listRef as never}
              onScroll={onScroll}
              scrollEventThrottle={scrollEventThrottle}
              onEndReached={onEndReached}
              data={connections}
              keyExtractor={(item: ProfileConnection) => item.id}
              contentContainerStyle={{
                paddingHorizontal: theme.spacing.md,
                paddingBottom: insets.bottom + LIST_BOTTOM_INSET,
              }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }: { item: ProfileConnection }) => (
                <ConnectionListItem connection={item} onPress={onItemPress} onToggleFollow={onToggleFollow} />
              )}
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
  footerLoader: {
    paddingVertical: theme.spacing.md,
    alignItems: 'center',
  },
}));
