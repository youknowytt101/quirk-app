/**
 * 【本版新增】底栏聊天图标 + 未读角标（docs/CHAT_PLAN.md C7 第 7 项）。
 * 数字取 chatStore.unreadTotal（startChatSync 时拉一次，实时消息 / 标已读时增减）；0 不画。
 * 没有未读消息、但动态有未读时画一个不带数字的点（2026-12-22：动态的入口在消息页最上面一行）。
 * 角标样式同会话列表的未读数（ConversationRow badge）：badge 蓝底胶囊、白字 caption、等宽数字，超过 99 显示 99+；
 * 贴在图标右上角，描一圈底栏底色（surfaceSheet）把它和图标分开。
 */
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { ChatTabIcon } from '../../components/icons/AppIcons';
import { useActivityUnreadStore } from '@quirk/data/state/activityUnreadStore';
import { useChatStore } from '@quirk/data/state/chatStore';

const BADGE_HEIGHT = 18;
/** 含 2 的描边，里面看得见的点是 8（同侧边栏、消息页动态行） */
const DOT_SIZE = 12;

export function ChatTabBadgeIcon({ color, size, focused }: { color: string; size: number; focused: boolean }) {
  const unread = useChatStore((s) => s.unreadTotal);
  const activityUnread = useActivityUnreadStore((s) => s.hasUnread);
  return (
    // 外层定成图标大小，角标按图标定位（不然被标签项撑宽，角标会跑到旁边）
    <View style={{ width: size, height: size }}>
      <ChatTabIcon color={color} size={size} focused={focused} />
      {unread > 0 ? (
        <View style={[styles.badge, { left: size * 0.55, top: -BADGE_HEIGHT / 3 }]} pointerEvents="none">
          <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
        </View>
      ) : activityUnread ? (
        <View style={[styles.dot, { left: size * 0.7, top: -DOT_SIZE / 4 }]} pointerEvents="none" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  badge: {
    position: 'absolute',
    minWidth: BADGE_HEIGHT,
    height: BADGE_HEIGHT,
    paddingHorizontal: theme.spacing.xxs,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.unread,
    borderWidth: 2,
    // 描边用底栏底色，和底栏融在一起
    borderColor: theme.colors.surfaceSheet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.unread,
    borderWidth: 2,
    borderColor: theme.colors.surfaceSheet,
  },
  // badge 两套主题都是蓝底，字用调色板白（同 ConversationRow）
  badgeText: {
    ...theme.typography.subtext3,
    color: theme.colors.onMedia,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
}));
