/**
 * 【本版新增】聊天页一条消息（docs/CHAT_PLAN.md C7 第 2 项；设计语言见 CHAT_CHATPACK_ANALYSIS 6.5）。
 * - 自己的：靠右，底色 surfaceInverted、字 inverted；对方的：靠左，底色 elevated、字 primary
 * - 头像（2026-11-23 用户要求：私信、群聊、自己的都带）：连续同一人的一串里最后一条旁边画头像（smallPlus 32），
 *   对方在左、自己在右，其余留同宽空位；群聊对方一串的第一条上面画名字（caption tertiary）
 * - 气泡圆角 lg(20)，同一串内靠自己一侧的角收成 xs(8)；最大宽 75%
 * - 图片：AppImage 按原图比例，宽 BUBBLE_IMAGE_WIDTH，高限在 0.6 ~ 1.4 倍宽之间；乐观消息先显示本地图
 * - 点图片：看大图（ImageViewer）；发送失败的消息点按仍是重发 / 删除
 * - 转积分（2026-12-24）：圆底图标 + 数量 + 「转账」，点了进我的积分
 * - 撤回：居中一行 caption tertiary（不画气泡）
 * - 自己发送中：气泡半透明；发送失败：气泡左边红色感叹号，点按弹重试 / 删除
 * - C9：气泡顶部「转发的消息」小字；引用块（左边竖线 + 原发送者名 + 摘要 / [图片] / 原消息已撤回，点了跳到原消息）；
 *   正文里被提及的人的「@昵称」加粗；气泡下方回应胶囊（emoji + 人数，自己点过的描边加深，点了切换）和「已编辑」；
 *   highlighted：跳转过来时整行底色闪一下。
 */
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { AppImage } from '../../components/AppImage';
import { Avatar } from '../../components/Avatar';
import { CreditsIcon } from '../../components/icons';
import { ErrorIcon } from '../../components/icons/SvgIcons';
import type { ChatMessage } from '@quirk/data/models/chat';
import type { ImageSource } from '@quirk/data/models/content';
import { formatCredits } from '../credits/creditFormat';

export const BUBBLE_IMAGE_WIDTH = 220;
/** 气泡旁头像边长（状态行按它缩进） */
export const BUBBLE_AVATAR_SIZE = 32;
const AVATAR = BUBBLE_AVATAR_SIZE;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 正文按被提及的人的「@昵称」切开，昵称段加粗（长名字优先匹配） */
function bodyParts(body: string, names: string[]): { text: string; mention: boolean }[] {
  const unique = [...new Set(names.filter(Boolean))].sort((a, b) => b.length - a.length);
  if (unique.length === 0) return [{ text: body, mention: false }];
  const re = new RegExp(`(@(?:${unique.map(escapeRegExp).join('|')}))`, 'g');
  return body
    .split(re)
    .filter((s) => s.length > 0)
    .map((text) => ({ text, mention: unique.some((n) => text === `@${n}`) }));
}

export function MessageBubble({
  message,
  mine,
  myUserId,
  showSenderName,
  showAvatar,
  avatar,
  avatarSeed,
  firstInRun,
  lastInRun,
  retractedLabel,
  highlighted = false,
  nameOf,
  onLongPress,
  onFailedPress,
  onAvatarPress,
  onImagePress,
  onReplyPress,
  onReactionPress,
  onTransferPress,
}: {
  message: ChatMessage;
  mine: boolean;
  myUserId: string | null;
  /** 群聊对方一串的第一条：气泡上方画名字 */
  showSenderName: boolean;
  /** 一串的最后一条：旁边画头像（其余留同宽空位） */
  showAvatar: boolean;
  /** 发送者头像（自己的消息由页面传当前用户头像，乐观消息没有 sender） */
  avatar: ImageSource | null;
  /** 默认头像取色（发送者 id） */
  avatarSeed?: string | null;
  firstInRun: boolean;
  lastInRun: boolean;
  retractedLabel: string;
  /** 跳转过来时高亮一下 */
  highlighted?: boolean;
  /** 用户 id → 显示名（引用块的原发送者、@提及） */
  nameOf: (userId: string) => string;
  onLongPress: (message: ChatMessage) => void;
  onFailedPress: (message: ChatMessage) => void;
  onAvatarPress: (userId: string) => void;
  /** 点图片看大图（传图片地址：乐观消息是本地图） */
  onImagePress: (uri: string) => void;
  /** 点引用块：跳到原消息 */
  onReplyPress: (messageId: string) => void;
  onReactionPress: (message: ChatMessage, emoji: string) => void;
  onTransferPress: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();

  if (message.deletedAt) {
    return (
      <View style={[styles.retractedRow, highlighted ? styles.highlighted : null]}>
        <Text style={styles.retracted}>{retractedLabel}</Text>
      </View>
    );
  }

  const imageUri = message.localImageUri ?? message.image?.uri ?? null;
  const ratio = message.image && message.image.width > 0 ? message.image.height / message.image.width : 1.25;
  const imageHeight = BUBBLE_IMAGE_WIDTH * Math.min(1.4, Math.max(0.6, ratio));
  const failed = message.status === 'failed';
  const senderName = message.sender?.name || message.sender?.username || '';
  const reply = message.replyTo;
  // 有引用 / 转发标记时，纯图片也要留内边距（上面有文字）
  const imageOnly = imageUri != null && !message.body && !reply && !message.forwarded;

  // 同一串内靠自己一侧的角收小：上一条同人 → 收顶角，下一条同人 → 收底角
  const sideCorners = mine
    ? {
        borderTopRightRadius: firstInRun ? theme.borderRadius.lg : theme.borderRadius.xs,
        borderBottomRightRadius: lastInRun ? theme.borderRadius.lg : theme.borderRadius.xs,
      }
    : {
        borderTopLeftRadius: firstInRun ? theme.borderRadius.lg : theme.borderRadius.xs,
        borderBottomLeftRadius: lastInRun ? theme.borderRadius.lg : theme.borderRadius.xs,
      };

  const avatarSlot = (
    <View style={mine ? styles.avatarSlotMine : styles.avatarSlot}>
      {showAvatar ? (
        <Pressable accessibilityRole="button" onPress={() => onAvatarPress(message.senderId)}>
          <Avatar source={avatar} size="smallPlus" seed={avatarSeed} />
        </Pressable>
      ) : null}
    </View>
  );

  const replyText = reply
    ? reply.deleted
      ? t('chat.quoteRetracted')
      : reply.isTransfer
        ? t('chat.transferPreview')
        : reply.isImage
          ? t('chat.photo')
          : reply.excerpt
    : '';
  const parts = message.body ? bodyParts(message.body, message.mentionUserIds.map(nameOf)) : [];
  const hasFooter = message.reactions.length > 0 || message.editedAt != null;

  return (
    <View style={[styles.row, mine ? styles.rowMine : null, lastInRun ? styles.rowRunEnd : null, highlighted ? styles.highlighted : null]}>
      {mine ? null : avatarSlot}
      {failed ? (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => onFailedPress(message)} style={styles.failedIcon}>
          <ErrorIcon size={20} color={theme.colors.danger} />
        </Pressable>
      ) : null}
      <View style={[styles.column, mine ? styles.columnMine : null]}>
        {showSenderName && senderName ? <Text style={styles.senderName}>{senderName}</Text> : null}
        <Pressable
          onLongPress={() => onLongPress(message)}
          onPress={failed ? () => onFailedPress(message) : message.transfer ? onTransferPress : imageUri ? () => onImagePress(imageUri) : undefined}
          delayLongPress={300}
          style={[
            styles.bubble,
            mine ? styles.bubbleMine : styles.bubbleTheirs,
            sideCorners,
            imageOnly ? styles.bubbleImageOnly : null,
            message.status === 'sending' ? styles.sending : null,
          ]}
        >
          {message.forwarded ? <Text style={[styles.forwarded, mine ? styles.faintMine : null]}>{t('chat.forwardedLabel')}</Text> : null}
          {reply ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onReplyPress(reply.id)}
              onLongPress={() => onLongPress(message)}
              style={[styles.quote, mine ? styles.quoteMine : null]}
            >
              <Text style={[styles.quoteName, mine ? styles.faintMine : null]} numberOfLines={1}>
                {nameOf(reply.senderId)}
              </Text>
              <Text style={[styles.quoteText, mine ? styles.faintMine : null]} numberOfLines={2}>
                {replyText}
              </Text>
            </Pressable>
          ) : null}
          {message.transfer ? (
            <View style={styles.transfer}>
              <View style={[styles.transferIcon, mine ? styles.transferIconMine : null]}>
                <CreditsIcon size={20} color={mine ? theme.colors.actionPrimary : theme.colors.textPrimary} />
              </View>
              <View>
                <Text style={[styles.transferAmount, mine ? styles.bodyMine : null]}>
                  {t('credits.amount', { amount: formatCredits(message.transfer.amount, i18n.language) })}
                </Text>
                <Text style={[styles.transferNote, mine ? styles.faintMine : null]}>{t(mine ? 'credits.kind.transferOut' : 'credits.kind.transferIn')}</Text>
              </View>
            </View>
          ) : null}
          {imageUri ? (
            <AppImage
              source={imageUri}
              // 纯图片：四角和气泡一致（expo-image 在安卓上不被父级的分角圆角裁切，要自己设）
              style={[styles.image, { height: imageHeight }, imageOnly ? [styles.imageOnly, sideCorners] : styles.imageWithText]}
              contentFit="cover"
              placeholder={message.image?.blurhash ? { blurhash: message.image.blurhash } : undefined}
            />
          ) : null}
          {parts.length > 0 ? (
            <Text style={[styles.body, mine ? styles.bodyMine : null]}>
              {parts.map((p, i) =>
                p.mention ? (
                  <Text key={i} style={styles.mention}>
                    {p.text}
                  </Text>
                ) : (
                  p.text
                ),
              )}
            </Text>
          ) : null}
        </Pressable>
        {hasFooter ? (
          <View style={[styles.footer, mine ? styles.footerMine : null]}>
            {message.reactions.map((r) => {
              const reacted = myUserId != null && r.userIds.includes(myUserId);
              return (
                <Pressable
                  key={r.emoji}
                  accessibilityRole="button"
                  accessibilityState={{ selected: reacted }}
                  onPress={() => onReactionPress(message, r.emoji)}
                  style={[styles.chip, reacted ? styles.chipMine : null]}
                >
                  <Text style={styles.chipEmoji}>{r.emoji}</Text>
                  {r.count > 1 ? <Text style={styles.chipCount}>{r.count}</Text> : null}
                </Pressable>
              );
            })}
            {message.editedAt ? <Text style={styles.edited}>{t('chat.edited')}</Text> : null}
          </View>
        ) : null}
      </View>
      {mine ? avatarSlot : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: theme.spacing.md,
    marginTop: theme.spacing.xxxs,
  },
  rowMine: { justifyContent: 'flex-end' },
  // 一串结束后和下一串之间多留一点
  rowRunEnd: { marginBottom: theme.spacing.xs },
  highlighted: { backgroundColor: theme.colors.surfaceCard },
  avatarSlot: { width: AVATAR, marginRight: theme.spacing.xs },
  avatarSlotMine: { width: AVATAR, marginLeft: theme.spacing.xs },
  failedIcon: { alignSelf: 'center', marginRight: theme.spacing.xs },
  // 两边都有头像槽，气泡最大宽收到 70%
  column: { maxWidth: '70%', alignItems: 'flex-start' },
  columnMine: { alignItems: 'flex-end' },
  senderName: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
    marginLeft: theme.spacing.sm,
    marginBottom: theme.spacing.xxs,
  },
  bubble: {
    borderRadius: theme.borderRadius.lg,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    overflow: 'hidden',
  },
  bubbleMine: { backgroundColor: theme.colors.actionPrimary },
  bubbleTheirs: { backgroundColor: theme.colors.surfaceCard },
  bubbleImageOnly: { paddingHorizontal: 0, paddingVertical: 0 },
  sending: { opacity: 0.6 },
  forwarded: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
    marginBottom: theme.spacing.xxs,
  },
  // 自己气泡是反色底：次要文字用反色字降透明度
  faintMine: { color: theme.colors.onAction, opacity: 0.7 },
  quote: {
    borderLeftWidth: 2,
    borderLeftColor: theme.colors.textTertiary,
    paddingLeft: theme.spacing.xs,
    marginBottom: theme.spacing.xxs,
    marginTop: theme.spacing.xxs,
  },
  quoteMine: { borderLeftColor: theme.colors.onAction },
  quoteName: { ...theme.typography.subtext2Medium, color: theme.colors.textSecondary },
  quoteText: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  // 纯图片时圆角交给外层气泡（串内收角才看得出）；带文字时图片自己圆角
  image: { width: BUBBLE_IMAGE_WIDTH },
  imageOnly: { borderRadius: theme.borderRadius.lg },
  imageWithText: {
    borderRadius: theme.borderRadius.md,
    marginBottom: theme.spacing.xs,
    marginHorizontal: -theme.spacing.sm + theme.spacing.xxs,
    marginTop: theme.spacing.xxs,
  },
  body: { ...theme.typography.body, color: theme.colors.textPrimary },
  bodyMine: { color: theme.colors.onAction },
  mention: { ...theme.typography.medium },
  transfer: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingVertical: theme.spacing.xxs, paddingRight: theme.spacing.md },
  transferIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceControl,
  },
  transferIconMine: { backgroundColor: theme.colors.onAction },
  transferAmount: { ...theme.typography.bodyBold, color: theme.colors.textPrimary, fontVariant: ['tabular-nums'] },
  transferNote: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.xxs, marginTop: theme.spacing.xxs },
  footerMine: { justifyContent: 'flex-end' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxxs,
    height: 24,
    paddingHorizontal: theme.spacing.xs,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfacePage,
  },
  chipMine: { borderColor: theme.colors.actionPrimary },
  chipEmoji: { ...theme.typography.subtext2 },
  chipCount: { ...theme.typography.subtext2, color: theme.colors.textSecondary, fontVariant: ['tabular-nums'] },
  edited: { ...theme.typography.subtext2, color: theme.colors.textTertiary, marginHorizontal: theme.spacing.xxs },
  retractedRow: { alignItems: 'center', paddingVertical: theme.spacing.xs, paddingHorizontal: theme.spacing.md },
  retracted: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
}));
