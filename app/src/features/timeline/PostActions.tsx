/**
 * 时间线卡片底部的互动按钮（本版新增，参考版没有对应模块；2026-12-21）：评论 / 收藏 + 计数、分享。
 * 评论图标和底栏消息、帖子页同一个（2026-12-22 用户要求统一）。
 * 样式开关打开时才显示（shared/timeline/postActionsStyle）。
 * 布局（2026-12-21 用户要求，给以后的实时数据留好）：每个按钮一个等宽栏位，图标钉在栏位左边、数字往右长，
 * 数字出现 / 变长 / 跳动时图标和旁边的按钮都不动；数字用等宽数字。以后加按钮就在 buttons 里加一项，栏位自动均分。
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { TimelineCard } from '@quirk/data/models/timeline';
import { CustomPressable } from '../../components/CustomPressable';
import { BookmarkIcon } from '../../components/icons';
import { ChatTabIcon } from '../../components/icons/AppIcons';
import { ShareIcon } from '../../components/icons/SvgIcons';
import { formatCompactCount } from '../../utils/compactCount';

const ICON = 20;

type Props = { card: TimelineCard | null | undefined; onComment: () => void; onSave: () => void; onShare: () => void };
type Button = { key: string; label: string; count?: number; active?: boolean; icon: (color: string) => ReactNode; onPress: () => void };

export function PostActions({ card, onComment, onSave, onShare }: Props) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const saved = card?.saved === true;
  const buttons: Button[] = [
    {
      key: 'comment',
      label: t('comments.title'),
      count: card?.commentCount,
      icon: (color) => <ChatTabIcon size={ICON} color={color} />,
      onPress: onComment,
    },
    {
      key: 'save',
      label: saved ? t('element.saved') : t('element.saveAction'),
      count: card?.saveCount,
      active: saved,
      icon: (color) => <BookmarkIcon size={ICON} color={color} fill={saved ? color : 'none'} />,
      onPress: onSave,
    },
    { key: 'share', label: t('games.actions.share'), icon: (color) => <ShareIcon size={ICON} color={color} />, onPress: onShare },
  ];
  return buttons.map((button) => {
    const color = button.active ? theme.colors.textPrimary : theme.colors.textTertiary;
    const count = button.count ? formatCompactCount(button.count, i18n.language) : null;
    return (
      <View key={button.key} style={styles.slot}>
        <CustomPressable
          testID={`timeline.action.${button.key}`}
          accessibilityRole="button"
          accessibilityLabel={count ? `${button.label} ${count}` : button.label}
          style={styles.button}
          // 竖向已经占满整行，不往上盖住媒体
          hitSlop={{ left: 8, right: 8 }}
          onPress={button.onPress}
          // 长按按钮什么都不做，也不往外传成整条的长按（开收藏面板）
          onLongPress={() => {}}
        >
          {button.icon(color)}
          {count ? (
            <Text style={[styles.count, { color }]} numberOfLines={1}>
              {count}
            </Text>
          ) : null}
        </CustomPressable>
      </View>
    );
  });
}

const styles = StyleSheet.create((theme) => ({
  slot: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  button: { height: 40, minWidth: 40, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  count: { ...theme.typography.subtext2, fontVariant: ['tabular-nums'], flexShrink: 1 },
}));
