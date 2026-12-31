/**
 * 被屏蔽的账号（m2955 BlockedAccountItem 所在的页面）。
 * - container：flex 1、左右 16、paddingBottom 16（参考版底色 colors.surfaceGroupedPage；2026-11-23 用户要求对齐本版设计语言：
 *   改成 colors.surfacePage 白底，页头下一条分割线、行与行之间分割线（同聊天列表，从文字起始处开始），行上下各 12；
 *   灰底时头像占位圆和「取消拉黑」按钮底色都和背景同色、看不见）
 * - content：flexGrow 1、gap 16、marginTop 24
 * - 空态 emptyState：flex 1 居中、paddingTop 24，文字 placeholder
 *   （typography.body tertiary），设计参考就是这个状态
 * - 有数据时：FlatList，每行m2955 BlockedAccountItem（同 UserActivity 行：头像 + 名字 + @用户名，
 *   右侧「Unblock」）；解除后提示 toast.profileUnblocked 并从列表移除，失败提示 unblockProfileFailed
 * S4 子批 15：数据走 urql（m2955 useGetBlockedUsersQuery({ variables: { userId }, pause: !userId })，缺省 cache-first），
 * 拉黑 / 解除经 m1721 optimistic + m1733 updateUserProfileBlockedState 直接改缓存里的 blockedUsers.items，页面不再自己删行。
 * 加载中且没有数据时 3 行 UserActivitySkeleton（activity-blocked 变体）——变体细节没逐像素核，形状按 activity 页骨架，待确认。
 */
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { spacing } from '@quirk/tokens/tokens';
import { LIST_ROW_LEADING } from '../../components/ListRow';
import { Divider } from '../../components/Divider';
import { EmptyState } from '../../components/EmptyState';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Skeleton } from '../../components/Skeleton';
import { repositories } from '@quirk/data';
import type { ProfileConnection } from '@quirk/data/models/profile';
import { useBlockedUsers } from '@quirk/data/queries/smallQueries';
import { useSessionStore } from '@quirk/data/state/session';
import { useToastStore } from '../../state/toastStore';
import { ConnectionListItem } from '../shared/ConnectionListItem';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';

export function BlockedAccountsScreen({ navigation }: { navigation: { goBack: () => void } }) {
  // 点顶栏回顶（2026-12-19，state/scrollToTop）
  const scrollToTopRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(scrollToTopRef);
  const { t } = useTranslation();
  useHideDynamicBar();
  const userId = useSessionStore((s) => s.user?.id) ?? '';
  const { users, fetching } = useBlockedUsers(userId);
  // 解除成功的先从列表拿掉：缓存里的 blockedUsers 乐观更新实测没生效（11-23 双机回归：提示已取消拉黑，行还在）
  const [removed, setRemoved] = useState<string[]>([]);
  const items = useMemo(() => users.filter((u) => !removed.includes(u.id)), [users, removed]);
  const isLoading = fetching && items.length === 0;
  const [pendingId, setPendingId] = useState<string | null>(null);

  const unblock = async (user: ProfileConnection) => {
    setPendingId(user.id);
    try {
      await repositories.profile.setBlocked(user.id, false);
      setRemoved((list) => [...list, user.id]);
      useToastStore.getState().showSuccess({ text: t('toast.profileUnblocked') });
    } catch {
      useToastStore.getState().showError({ text: t('toast.unblockProfileFailed') });
    } finally {
      setPendingId(null);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader transparent title={t('settings.blockedAccounts')} onBack={navigation.goBack} />
      <View style={styles.container}>
        {isLoading ? (
          <BlockedSkeleton />
        ) : (
          <FlatList
            ref={scrollToTopRef as never}
            data={items}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            ItemSeparatorComponent={RowSeparator}
            renderItem={({ item }) => (
              <View style={styles.row}>
                <ConnectionListItem
                  compact
                  connection={item}
                  // m2955 不给 UserActivity 传 onPress：屏蔽列表的行本来就不可点（KI-12 取证结论）
                  action={{ text: t('settings.unblock'), onPress: () => unblock(item), loading: pendingId === item.id }}
                />
              </View>
            )}
            ListEmptyComponent={<EmptyState description={t('settings.noBlockedAccounts')} />}
          />
        )}
      </View>
    </View>
  );
}

function RowSeparator() {
  return <Divider start={LIST_ROW_LEADING + spacing.sm} />;
}

/** m2955 _temp6：Array.from({ length: 3 }) 个 UserActivitySkeleton（variant 'activity-blocked'），包在 loadingContainer 里 */
function BlockedSkeleton() {
  const { theme } = useUnistyles();
  return (
    <View style={styles.loadingContainer}>
      {[0, 1, 2].map((i) => (
        <View key={`blocked-skeleton-${i}`} style={styles.skeletonRow}>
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

const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.surfacePage,
  },
  row: { paddingVertical: theme.spacing.sm },
  container: {
    flex: 1,
    paddingBottom: theme.spacing.md,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.md,
  },
  content: {
    flexGrow: 1,
    marginTop: theme.spacing.xs,
  },
  // m2955 loadingContainer：marginTop spacing.xl、gap spacing.md
  loadingContainer: {
    marginTop: theme.spacing.xl,
    gap: theme.spacing.md,
  },
  // m2956 root / textGroup（同 ActivityScreen 骨架）
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: theme.spacing.sm,
  },
  skeletonText: {
    flex: 1,
    marginLeft: theme.spacing.sm,
  },
}));
