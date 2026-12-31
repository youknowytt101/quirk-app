/**
 * 帖子页的作者行和互动按钮（本版自有，2026-12-22）：
 * - 作者：头像、名字（Pro 徽章）、@用户名，点了进主页；右边关注 / 已关注（自己的帖子不显示）
 * - 互动按钮：评论 / 分享 / 收藏 / 下载 + 计数，每个一个等宽栏位，数字变化图标不动（同时间线卡片 PostActions）
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { repositories } from '@quirk/data';
import type { ElementEngagement } from '@quirk/data/models/comments';
import type { TimelineCard } from '@quirk/data/models/timeline';
import { useIsAuthorFollowed } from '@quirk/data/state/relationships';
import { useViewerId } from '@quirk/data/state/session';
import { Avatar } from '../../../components/Avatar';
import { Button } from '../../../components/Button';
import { CustomPressable } from '../../../components/CustomPressable';
import { BookmarkIcon, DownloadIcon } from '../../../components/icons';
import { ChatTabIcon } from '../../../components/icons/AppIcons';
import { ShareIcon } from '../../../components/icons/SvgIcons';
import { ensureSignedIn } from '../../../navigation/requireSignIn';
import { useToastStore } from '../../../state/toastStore';
import { formatCompactCount } from '../../../utils/compactCount';
import { ProUserBadge } from '../../shared/pro/ProBadge';
import type { InteractionBar } from '../comments/ElementInteractionSheet';

const AVATAR = 40;
const ICON = 20;

export function PostAuthor({ card, onOpenProfile }: { card: TimelineCard | null | undefined; onOpenProfile: (userId: string) => void }) {
  const { t } = useTranslation();
  const viewerId = useViewerId();
  const followed = useIsAuthorFollowed(card);
  if (card == null)
    return (
      <View style={styles.author}>
        <View style={styles.avatarPlaceholder} />
        <View style={styles.namePlaceholder} />
      </View>
    );
  const { author } = card;
  const toggleFollow = () => {
    // 登录后不自动重做：关注状态按账号重新取，由用户再点
    if (!ensureSignedIn()) return;
    const next = !followed;
    repositories.profile
      .setFollowing(author.id, next)
      .catch(() => useToastStore.getState().showError({ text: t(next ? 'toast.followFailed' : 'toast.unfollowFailed') }));
  };
  return (
    <View style={styles.author}>
      <CustomPressable
        testID="post.author"
        accessibilityRole="button"
        accessibilityLabel={author.name}
        style={styles.authorInfo}
        onPress={() => onOpenProfile(author.id)}
      >
        <Avatar source={author.avatar} size="small" seed={author.id} />
        <View style={styles.names}>
          <View style={styles.nameLine}>
            <Text style={styles.name} numberOfLines={1}>
              {author.name}
            </Text>
            {author.isPro ? <ProUserBadge /> : null}
          </View>
          {author.username ? (
            <Text style={styles.handle} numberOfLines={1}>
              @{author.username}
            </Text>
          ) : null}
        </View>
      </CustomPressable>
      {author.id === viewerId ? null : (
        <Button
          size="small"
          fitContent
          variant={followed ? 'secondary' : 'primary'}
          text={followed ? t('common.following') : t('common.follow')}
          onPress={toggleFollow}
        />
      )}
    </View>
  );
}

type ActionsProps = { bar: InteractionBar; engagement: ElementEngagement | null; onComment: () => void };

export function PostActionBar({ bar, engagement, onComment }: ActionsProps) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const color = theme.colors.textTertiary;
  const savedColor = bar.saved ? theme.colors.textPrimary : color;
  const buttons: { key: string; label: string; count?: number; active?: boolean; icon: ReactNode; onPress: () => void }[] = [
    { key: 'comment', label: t('comments.title'), count: engagement?.commentCount, icon: <ChatTabIcon size={ICON} color={color} />, onPress: onComment },
    { key: 'share', label: t('element.shareVia'), count: engagement?.shareCount, icon: <ShareIcon size={ICON} color={color} />, onPress: bar.onShare },
    {
      key: 'save',
      label: bar.saved ? t('element.saved') : t('element.saveAction'),
      count: engagement?.saveCount,
      active: bar.saved,
      icon: <BookmarkIcon size={ICON} color={savedColor} fill={bar.saved ? savedColor : 'none'} />,
      onPress: bar.onSave,
    },
    ...(bar.onDownload
      ? [
          {
            key: 'download',
            label: t('element.saveToCameraRoll'),
            count: engagement?.downloadCount,
            icon: <DownloadIcon size={ICON} color={color} />,
            onPress: bar.onDownload,
          },
        ]
      : []),
  ];
  return (
    <View style={styles.actions}>
      {buttons.map((button) => {
        const count = button.count ? formatCompactCount(button.count, i18n.language) : null;
        return (
          <View key={button.key} style={styles.slot}>
            <CustomPressable
              testID={`post.action.${button.key}`}
              accessibilityRole="button"
              accessibilityLabel={count ? `${button.label} ${count}` : button.label}
              accessibilityState={button.active != null ? { selected: button.active } : undefined}
              hitSlop={6}
              style={styles.action}
              onPress={button.onPress}
            >
              {button.icon}
              {count ? (
                <Text style={[styles.count, button.active ? styles.countActive : null]} numberOfLines={1}>
                  {count}
                </Text>
              ) : null}
            </CustomPressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  author: { height: 56, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md },
  authorInfo: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  avatarPlaceholder: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: theme.colors.surfaceCard },
  namePlaceholder: { width: 120, height: 12, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.surfaceCard },
  names: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  name: { ...theme.typography.bodyBold, color: theme.colors.textPrimary, flexShrink: 1 },
  handle: { ...theme.typography.body, color: theme.colors.textTertiary, marginTop: theme.spacing.xxxs },
  actions: { flexDirection: 'row', paddingHorizontal: theme.spacing.md },
  slot: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  action: { height: 44, minWidth: 40, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.iconGap },
  count: { ...theme.typography.subtext2, color: theme.colors.textTertiary, fontVariant: ['tabular-nums'] },
  countActive: { color: theme.colors.textPrimary },
}));
