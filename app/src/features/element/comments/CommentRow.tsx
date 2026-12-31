/**
 * 评论列表的一行（本版自有；2026-12-22 从 ElementInteractionSheet.tsx 拆出来，互动面板和帖子页共用）：
 * 顶层评论 / 回复 /「查看 N 条回复」/ 加载中、出错、空。行由 commentRows 从评论状态排出来，连线（ThreadLine）也在那里定。
 */
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { ElementComment } from '@quirk/data/models/comments';
import { EmptyState } from '../../../components/EmptyState';
import { ChatTabIcon } from '../../../components/icons/AppIcons';
import { ensureSignedIn } from '../../../navigation/requireSignIn';
import { openNoteLink } from '../../shared/timeline/openNoteLink';
import { CommentItem, REPLY_LEFT, ThreadLines, type ThreadLine } from './CommentItem';
import type { CommentComposer, CommentsData } from './useCommentComposer';

export type CommentRowItem =
  | { type: 'comment'; key: string; comment: ElementComment; thread: ThreadLine }
  | { type: 'reply'; key: string; comment: ElementComment; thread: ThreadLine }
  /** remaining：还有几条没露出来，0 = 全露出来了，这一行是「收起」；first：一条都还没露 */
  | { type: 'replies'; key: string; topId: string; remaining: number; first: boolean; loading: boolean }
  | { type: 'state'; key: string; kind: 'loading' | 'empty' | 'error' | 'more' };

export function commentRows(data: Pick<CommentsData, 'loading' | 'error' | 'comments' | 'replies' | 'loadingMore'>): CommentRowItem[] {
  if (data.loading) return [{ type: 'state', key: 'loading', kind: 'loading' }];
  if (data.error) return [{ type: 'state', key: 'error', kind: 'error' }];
  if (data.comments.length === 0) return [{ type: 'state', key: 'empty', kind: 'empty' }];
  const out: CommentRowItem[] = [];
  for (const c of data.comments) {
    const r = data.replies[c.id];
    const shown = r?.expanded ? r.items : [];
    // 拉完了就以拉到的为准：期间别人删了几条，数字可能还比露出来的多
    const remaining = r?.expanded && r.loaded && r.nextCursor == null ? 0 : Math.max(0, c.replyCount - shown.length);
    // 只有一条回复、已经露出来的不用「收起」
    const hasToggle = remaining > 0 || shown.length > 1 || r?.loading === true;
    out.push({ type: 'comment', key: c.id, comment: c, thread: shown.length > 0 || hasToggle ? 'start' : 'none' });
    shown.forEach((reply, i) => out.push({ type: 'reply', key: reply.id, comment: reply, thread: hasToggle || i < shown.length - 1 ? 'through' : 'end' }));
    if (hasToggle) out.push({ type: 'replies', key: `replies:${c.id}`, topId: c.id, remaining, first: shown.length === 0, loading: r?.loading === true });
  }
  if (data.loadingMore) out.push({ type: 'state', key: 'more', kind: 'more' });
  return out;
}

type Props = {
  item: CommentRowItem;
  data: CommentsData;
  composer: CommentComposer;
  onOpenProfile: (userId: string) => void;
  /** 头像预取完一批就加一，换 key 重挂头像（互动面板用，见 CommentSheet） */
  avatarEpoch?: number;
};

export function CommentRow({ item, data, composer, onOpenProfile, avatarEpoch = 0 }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  switch (item.type) {
    case 'comment':
    case 'reply':
      return (
        <CommentItem
          comment={item.comment}
          reply={item.type === 'reply'}
          thread={item.thread}
          onReply={() => composer.startReply(item.comment)}
          onLike={() => ensureSignedIn() && data.toggleLike(item.comment)}
          onMenu={() => composer.openCommentMenu(item.comment)}
          onOpenProfile={onOpenProfile}
          onOpenLink={(link) => openNoteLink(link, onOpenProfile)}
          onOpenImage={composer.setViewingImage}
          avatarEpoch={avatarEpoch}
        />
      );
    case 'replies': {
      const { topId, remaining, first, loading } = item;
      return (
        <View style={styles.replies}>
          <ThreadLines thread="end" turnAt={REPLIES_HEIGHT / 2} />
          {loading ? (
            <ActivityIndicator size="small" style={styles.repliesSpinner} color={theme.colors.textTertiary} />
          ) : (
            <Pressable
              testID="comments.replies"
              hitSlop={8}
              accessibilityRole="button"
              onPress={() => (remaining > 0 ? data.loadReplies(topId) : data.collapseReplies(topId))}
            >
              <Text style={styles.repliesText}>
                {remaining === 0 ? t('comments.hideReplies') : first ? t('comments.viewReplies', { count: remaining }) : t('comments.moreReplies')}
              </Text>
            </Pressable>
          )}
        </View>
      );
    }
    case 'state':
      if (item.kind === 'loading' || item.kind === 'more')
        return (
          <View style={styles.stateBox}>
            <ActivityIndicator color={theme.colors.textTertiary} />
          </View>
        );
      if (item.kind === 'error')
        return <EmptyState inline description={t('comments.loadFailed')} action={{ text: t('common.retry'), onPress: data.reload, variant: 'secondary' }} />;
      return <EmptyState inline icon={<ChatTabIcon size={28} color={theme.colors.textTertiary} />} description={t('comments.empty')} />;
  }
}

const REPLIES_HEIGHT = 36;

const styles = StyleSheet.create((theme) => ({
  replies: { height: REPLIES_HEIGHT, justifyContent: 'center', alignItems: 'flex-start', paddingLeft: REPLY_LEFT },
  repliesSpinner: { marginLeft: theme.spacing.xxs },
  repliesText: { ...theme.typography.subtext2Medium, color: theme.colors.textLink },
  stateBox: { alignItems: 'center', paddingVertical: theme.spacing.xxxl, gap: theme.spacing.sm },
}));
