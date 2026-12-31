/**
 * 一条评论 / 回复（帖子页和评论面板共用），2026-12-05 从 ElementInteractionSheet.tsx 拆出来；2026-12-22 用户要求对照 X / TikTok 重排：
 * - 名字一行：名字、Pro 徽章、「作者」标、时间，右边「…」开菜单（复制 / 举报 / 删除，长按整条也开）
 * - 正文：网址、#话题可点（shared/timeline/noteLinks）；点正文以外的空白处或正文都是回复这条（照 TikTok）
 * - 配图（2026-12-22）在正文下面（CommentImage），点开看大图；只发图的没有正文那段
 * - 正文下面一排：点赞、回复，各带数字；元素作者赞过的在后面标「作者赞过」
 * - 有回复露出来时，从头像往下画一条线把整串连起来（照 X）；线怎么画由 commentRows 给（thread）
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { formatTimeAgoShort } from '@quirk/core/timeAgo';
import type { ElementComment } from '@quirk/data/models/comments';
import { Avatar } from '../../../components/Avatar';
import { CustomPressable } from '../../../components/CustomPressable';
import { HeartIcon } from '../../../components/icons';
import { ChatTabIcon } from '../../../components/icons/AppIcons';
import { MoreIcon } from '../../../components/icons/SvgIcons';
import { formatCompactCount } from '../../../utils/compactCount';
import { ProUserBadge } from '../../shared/pro/ProBadge';
import { parseNote, type NoteLink } from '../../shared/timeline/noteLinks';
import { CommentImage } from './CommentImage';

const ICON = 16;
const TOP_AVATAR = 32;
const REPLY_AVATAR = 24;
const LINE = 1.5;

/** 这一行在整串里的位置：start 从头像往下，through 上下穿过，end 从上面拐进来，none 不画 */
export type ThreadLine = 'none' | 'start' | 'through' | 'end';

export function ThreadLines({ thread, turnAt }: { thread: ThreadLine; turnAt: number }) {
  if (thread === 'none') return null;
  if (thread === 'start') return <View style={styles.lineFromAvatar} />;
  return (
    <>
      <View style={[styles.lineTurn, { height: turnAt }]} />
      {thread === 'through' ? <View style={styles.lineThrough} /> : null}
    </>
  );
}

type Props = {
  comment: ElementComment;
  reply: boolean;
  thread: ThreadLine;
  onReply: () => void;
  onLike: () => void;
  onMenu: () => void;
  onOpenProfile: (userId: string) => void;
  onOpenLink: (link: NoteLink) => void;
  onOpenImage: (uri: string) => void;
  /** 头像预取完一批就加一，换 key 重挂头像（见 CommentSheet avatarEpoch） */
  avatarEpoch: number;
};

export function CommentItem({ comment: c, reply, thread, onReply, onLike, onMenu, onOpenProfile, onOpenLink, onOpenImage, avatarEpoch }: Props) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const name = c.author?.name || c.author?.username || t('comments.deletedUser');
  const openAuthor = () => c.author && onOpenProfile(c.author.id);
  const segments = useMemo(() => parseNote(c.body), [c.body]);
  const count = (n: number) => (n > 0 ? <Text style={styles.count}>{formatCompactCount(n, i18n.language)}</Text> : null);
  return (
    <Pressable
      testID={reply ? 'comments.reply' : 'comments.item'}
      onPress={onReply}
      onLongPress={onMenu}
      delayLongPress={350}
      disabled={c.pending}
      style={[styles.comment, reply ? styles.reply : null, c.pending ? styles.pending : null]}
    >
      <ThreadLines thread={thread} turnAt={REPLY_TOP + REPLY_AVATAR / 2} />
      <Pressable onPress={openAuthor} hitSlop={4} accessibilityRole="button" accessibilityLabel={name}>
        <Avatar key={avatarEpoch} source={c.author?.avatar ?? null} size={reply ? 'extraSmall' : 'smallPlus'} seed={c.authorId} />
      </Pressable>
      <View style={styles.main}>
        <View style={styles.nameLine}>
          <Text style={styles.name} numberOfLines={1} onPress={openAuthor}>
            {name}
          </Text>
          {c.author?.isPro ? <ProUserBadge /> : null}
          {c.isElementOwner ? <Text style={styles.authorTag}>{t('comments.author')}</Text> : null}
          <Text style={styles.time} numberOfLines={1}>
            {c.pending ? t('comments.sending') : formatTimeAgoShort(c.createdAt)}
          </Text>
          <View style={styles.menu}>
            <Pressable testID="comments.more" hitSlop={12} disabled={c.pending} accessibilityRole="button" accessibilityLabel={t('a11y.more')} onPress={onMenu}>
              <MoreIcon size={ICON} color={theme.colors.textTertiary} />
            </Pressable>
          </View>
        </View>
        {c.body || (reply && c.replyToUser) ? (
          <Text style={styles.body}>
            {reply && c.replyToUser ? (
              <Text style={styles.link} onPress={() => onOpenProfile(c.replyToUser!.id)}>
                @{c.replyToUser.username ?? c.replyToUser.name}{' '}
              </Text>
            ) : null}
            {segments.map((segment, i) =>
              segment.link ? (
                <Text key={i} style={styles.link} accessibilityRole="link" suppressHighlighting onPress={() => onOpenLink(segment.link!)}>
                  {segment.text}
                </Text>
              ) : (
                segment.text
              ),
            )}
          </Text>
        ) : null}
        {c.image ? <CommentImage key={`image:${avatarEpoch}`} comment={c} onOpen={onOpenImage} onLongPress={onMenu} /> : null}
        <View style={styles.actions}>
          <CustomPressable
            testID="comments.like"
            style={styles.action}
            hitSlop={{ left: 10 }}
            disabled={c.pending}
            accessibilityRole="button"
            accessibilityLabel={t('comments.like')}
            accessibilityState={{ selected: c.likedByMe }}
            onPress={onLike}
          >
            <HeartIcon
              size={ICON}
              color={c.likedByMe ? theme.colors.danger : theme.colors.textTertiary}
              fill={c.likedByMe ? theme.colors.danger : 'none'}
              strokeWidth={1.8}
            />
            {count(c.likeCount)}
          </CustomPressable>
          <CustomPressable
            testID="comments.replyTo"
            style={styles.action}
            disabled={c.pending}
            accessibilityRole="button"
            accessibilityLabel={t('comments.reply')}
            onPress={onReply}
          >
            <ChatTabIcon size={ICON} color={theme.colors.textTertiary} />
            {reply ? null : count(c.replyCount)}
          </CustomPressable>
          {c.likedByElementOwner ? (
            <View style={styles.ownerLiked}>
              <HeartIcon size={12} color={theme.colors.danger} fill={theme.colors.danger} />
              <Text style={styles.ownerLikedText} numberOfLines={1}>
                {t('comments.likedByAuthor')}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** 顶层 / 回复这一行头像上面的留白 */
const TOP_TOP = 12;
const REPLY_TOP = 8;
const SIDE = 16;
const GAP = 12;
/** 连线的横向位置：顶层头像正中 */
const LINE_LEFT = SIDE + (TOP_AVATAR - LINE) / 2;
/** 回复和「查看回复」那行的左边：和顶层的正文对齐 */
export const REPLY_LEFT = SIDE + TOP_AVATAR + GAP;
/** 拐弯的横段停在回复头像前面一点 */
const TURN_WIDTH = REPLY_LEFT - LINE_LEFT - 6;

const styles = StyleSheet.create((theme) => ({
  comment: { flexDirection: 'row', gap: GAP, paddingHorizontal: SIDE, paddingTop: TOP_TOP },
  reply: { paddingLeft: REPLY_LEFT, paddingTop: REPLY_TOP, gap: theme.spacing.xs },
  pending: { opacity: 0.55 },
  lineFromAvatar: {
    position: 'absolute',
    left: LINE_LEFT,
    top: TOP_TOP + TOP_AVATAR + 4,
    bottom: 0,
    width: LINE,
    backgroundColor: theme.colors.border,
  },
  lineTurn: {
    position: 'absolute',
    left: LINE_LEFT,
    top: 0,
    width: TURN_WIDTH,
    borderLeftWidth: LINE,
    borderBottomWidth: LINE,
    borderBottomLeftRadius: 10,
    borderColor: theme.colors.border,
  },
  lineThrough: { position: 'absolute', left: LINE_LEFT, top: 0, bottom: 0, width: LINE, backgroundColor: theme.colors.border },
  main: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs, minWidth: 0 },
  name: { ...theme.typography.bodyBold, color: theme.colors.textPrimary, flexShrink: 1 },
  authorTag: {
    ...theme.typography.subtext3,
    color: theme.colors.textPrimary,
    backgroundColor: theme.colors.surfaceSheetCard,
    borderRadius: theme.borderRadius.xxs,
    paddingHorizontal: theme.spacing.xxs,
    paddingVertical: theme.spacing.xxxs,
    overflow: 'hidden',
  },
  time: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  menu: { marginLeft: 'auto', paddingLeft: theme.spacing.xs },
  body: { ...theme.typography.body, color: theme.colors.textPrimary, marginTop: theme.spacing.xxxs },
  link: { color: theme.colors.textLink },
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  action: { height: 36, minWidth: 44, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.iconGap },
  count: { ...theme.typography.subtext2, color: theme.colors.textTertiary, fontVariant: ['tabular-nums'] },
  ownerLiked: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  ownerLikedText: { ...theme.typography.subtext2, color: theme.colors.textTertiary, flexShrink: 1 },
}));
