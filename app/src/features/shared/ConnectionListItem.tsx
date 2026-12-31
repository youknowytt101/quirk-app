/**
 * 关注者 / 正在关注列表里的一行（m2680 ConnectionListItem + m2622 UserActivity）。
 * - 外层 container：row、居中、space-between，paddingBottom 12（m2680 item）
 * - 左侧 content：row、gap 8、flex 1、minWidth 0；头像 Avatar size='small'（40）
 * - 文字列 textContainer flex 1 minWidth 0：
 *   名字 typography.bodyBold、@用户名 + 认证徽章用 typography.body tertiary；
 *   本版：Pro 用户 @用户名后面加 PRO 徽章（features/pro ProUserBadge）
 * - 右侧 actionContainer：宽 = 屏宽 × 0.26、alignItems flex-end（m2622 actionContainer 的
 *   非 auto 分支），里面是铺满的 Follow 按钮（Button size='small'，高 34）
 */
import { useTranslation } from 'react-i18next';
import { Text, View, useWindowDimensions } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { ListRow } from '../../components/ListRow';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { VerifiedBadgeIcon } from '../../components/icons/AppIcons';
import type { ProfileConnection } from '@quirk/data/models/profile';
import { useViewerId } from '@quirk/data/state/session';
import { ProUserBadge } from './pro/ProBadge';

/** m2622 actionContainer：屏宽的 26% */
export const ACTION_CONTAINER_WIDTH_RATIO = 0.26;

export function ConnectionListItem({
  connection,
  onPress,
  onToggleFollow,
  action,
  compact,
  badge,
  subtitle,
}: {
  connection: ProfileConnection;
  /** 点行进主页；不传则整行不可点（m2622 无 onPress 分支，m2955 屏蔽列表就是这样） */
  onPress?: (userId: string) => void;
  onToggleFollow?: (connection: ProfileConnection) => void;
  /** 覆盖右侧按钮（屏蔽列表的「Unblock」，m2955 用同一个 UserActivity 行） */
  action?: { text: string; onPress: () => void; loading?: boolean };
  /** m2680 compact：paddingBottom 0（元素连接面板 m2666 用分隔条控制行距） */
  compact?: boolean;
  /** 名字后面的小标签（本版新增：元素连接面板给上传者标「上传者」） */
  badge?: string;
  /** 第二行换成这段文字（不显示 @用户名；本版新增：附近的人显示「x 公里以内」） */
  subtitle?: string;
}) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { width } = useWindowDimensions();
  // m2680：normalizeId(user.id) === normalizeId(当前用户) 时 showActionButton = false，
  // m2622 整个 actionContainer 不画（关注列表里出现自己时没有 Follow 按钮）
  const viewerId = useViewerId();
  const showActionButton = viewerId == null || connection.id !== viewerId;

  return (
    <View style={compact ? null : styles.spaced}>
      <ListRow
        flush
        strong
        leading={<Avatar source={connection.avatar} size="small" isVerified={connection.isVerified} seed={connection.id} />}
        title={connection.name}
        afterTitle={
          badge ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
          ) : null
        }
        subtitle={
          <View style={styles.metaRow}>
            <Text style={styles.meta} numberOfLines={1}>
              {subtitle ?? `@${connection.username}`}
            </Text>
            {connection.isVerified ? <VerifiedBadgeIcon size={16} color={theme.colors.textTertiary} /> : null}
            {connection.isPro ? <ProUserBadge /> : null}
          </View>
        }
        trailing={
          showActionButton ? (
            <View style={{ width: width * ACTION_CONTAINER_WIDTH_RATIO }}>
              {action != null ? (
                <Button fullWidth size="small" variant="secondary" text={action.text} loading={action.loading} onPress={action.onPress} />
              ) : (
                <Button
                  fullWidth
                  size="small"
                  variant={connection.isFollowed ? 'secondary' : 'primary'}
                  text={connection.isFollowed ? t('common.following') : t('common.follow')}
                  onPress={() => onToggleFollow?.(connection)}
                />
              )}
            </View>
          ) : null
        }
        accessibilityLabel={`${connection.name}, @${connection.username}`}
        onPress={onPress ? () => onPress(connection.id) : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  spaced: { paddingBottom: theme.spacing.sm },
  badge: {
    paddingHorizontal: theme.spacing.iconGap,
    borderRadius: theme.borderRadius.xxs,
    backgroundColor: theme.colors.surfaceCard,
  },
  badgeText: {
    ...theme.typography.subtext2,
    color: theme.colors.textSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxs,
    minWidth: 0,
  },
  meta: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
    flexShrink: 1,
  },
}));
