/**
 * 【本版新增】会话列表一行（参考版没有聊天；docs/CHAT_PLAN.md C7 第 1 项，设计语言见 CHAT_CHATPACK_ANALYSIS 6.5）：
 * 头像（ChatAvatar）+ 名字（私信是对方名字 + PRO 徽章，群是群名）+ 最后一条预览（正在输入优先）+ 右上时间 + 未读数（badge 蓝底胶囊）。
 * 点整行进聊天；私信点头像进对方主页（2026-12-24 用户要求），群没有主页，点头像也进聊天。
 * C9：未读里有人提及我时预览前加「[有人@你]」（alert 色）。
 * 字号只用 regularPlus / regular / caption，颜色只用主题 token；行内间距 spacing.sm，左右 spacing.md。
 * 2026-12-07：行外面套了左滑（ConversationSwipeRow），点击改用 RN 自带的 Pressable（按下变浅底）——手势库的 Pressable 在 Android 上是原生按钮，
 * 一按下就占住触摸，左滑起不来、松手还会当成点击；RN 的在滑动手势激活时会被取消。列表 keyboardShouldPersistTaps="handled"，键盘开着也一下点得动。
 */
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { chatPeer, type ChatConversation, type ChatMessage } from '@quirk/data/models/chat';
import { formatTimeAgoShort } from '@quirk/core/timeAgo';
import { ListRow } from '../../components/ListRow';
import { ProUserBadge } from '../shared/pro/ProBadge';
import { ChatAvatar } from './ChatAvatar';

type T = ReturnType<typeof useTranslation>['t'];

export function conversationTitle(c: ChatConversation, myUserId: string | null, t: T): string {
  if (c.kind === 'group') {
    if (c.name) return c.name;
    const names = c.participants.filter((p) => p.userId !== myUserId).map((p) => p.user?.name || p.user?.username || t('chat.deletedUser'));
    return names.slice(0, 3).join('、') || t('chat.untitledGroup');
  }
  const peer = myUserId ? chatPeer(c, myUserId) : undefined;
  return peer?.user?.name || peer?.user?.username || t('chat.deletedUser');
}

function previewOf(m: ChatMessage | null, c: ChatConversation, myUserId: string | null, t: T): string {
  if (!m) return t('chat.noMessagesYet');
  if (m.deletedAt) return m.senderId === myUserId ? t('chat.youRetracted') : t('chat.messageRetracted');
  const text = m.body || (m.transfer ? t('chat.transferPreview') : m.image ? t('chat.photo') : '');
  if (m.senderId === myUserId) return t('chat.youPrefix', { text });
  if (c.kind === 'group') {
    const sender = m.sender?.name || m.sender?.username || t('chat.deletedUser');
    return `${sender}: ${text}`;
  }
  return text;
}

export function ConversationRow({
  conversation,
  myUserId,
  typingName,
  onPress,
  onOpenUser,
}: {
  conversation: ChatConversation;
  myUserId: string | null;
  /** 有人正在输入：私信给空串（只显示「正在输入…」），群给名字 */
  typingName: string | null;
  onPress: (conversationId: string) => void;
  onOpenUser: (userId: string) => void;
}) {
  const { t } = useTranslation();
  const unread = conversation.unreadCount;
  const peer = conversation.kind === 'direct' && myUserId ? chatPeer(conversation, myUserId) : undefined;
  const avatar = <ChatAvatar conversation={conversation} myUserId={myUserId} />;
  const preview =
    typingName != null
      ? typingName
        ? t('chat.typingNamed', { name: typingName })
        : t('chat.typing')
      : previewOf(conversation.lastMessage, conversation, myUserId, t);

  return (
    <Pressable accessibilityRole="button" onPress={() => onPress(conversation.id)} style={({ pressed }) => (pressed ? styles.rowPressed : styles.row)}>
      <ListRow
        leading={
          peer?.user ? (
            <Pressable
              testID="conversation.avatar"
              accessibilityRole="button"
              accessibilityLabel={t('chat.viewProfile')}
              hitSlop={8}
              onPress={() => onOpenUser(peer.userId)}
            >
              {avatar}
            </Pressable>
          ) : (
            avatar
          )
        }
        title={conversationTitle(conversation, myUserId, t)}
        strong={unread > 0}
        afterTitle={peer?.user?.isPro ? <ProUserBadge /> : null}
        titleEnd={<Text style={styles.time}>{formatTimeAgoShort(conversation.lastActivityAt)}</Text>}
        subtitle={
          <View style={styles.previewRow}>
            <Text style={[styles.preview, typingName != null || unread > 0 ? styles.previewStrong : null]} numberOfLines={1}>
              {/* C9：未读里有人提及我（正在输入时不显示） */}
              {conversation.mentionedMe && typingName == null ? <Text style={styles.mentioned}>{t('chat.mentionedYou')} </Text> : null}
              {preview}
            </Text>
            {unread > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
              </View>
            ) : null}
          </View>
        }
      />
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  row: { backgroundColor: theme.colors.surfacePage },
  rowPressed: { backgroundColor: theme.colors.surfaceCard },
  time: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  preview: { ...theme.typography.subtext1, color: theme.colors.textTertiary, flex: 1 },
  previewStrong: { color: theme.colors.textSecondary },
  mentioned: { color: theme.colors.danger },
  badge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: theme.spacing.iconGap,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.unread,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // badge 两套主题都是蓝底，字用调色板白（不随主题反色）
  badgeText: { ...theme.typography.subtext2, color: theme.colors.onMedia, fontVariant: ['tabular-nums'] },
}));
