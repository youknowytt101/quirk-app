/**
 * AI 面板最上面「我发给 AI 的帖子」（本版自有，2026-12-22 用户要求，照 X 手机 App）：左边我的头像，右边一张帖子卡片
 * （作者、最多三行正文、第一张图的缩略图），下面接 AI 的回答。只是看的，点不了。
 */
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import type { FeedElement } from '@quirk/data';
import type { CommentUser } from '@quirk/data/models/comments';
import type { TimelineCard } from '@quirk/data/models/timeline';
import { AppImage } from '../../../components/AppImage';
import { Avatar } from '../../../components/Avatar';
import { CONTENT_BLUR_RADIUS, useContentTreatment } from '../../shared/tiles/useContentTreatment';

const THUMB = 56;

export type SharedPostContent = { author: TimelineCard['author'] | null; excerpt: string; element: FeedElement | null };

/** 内容过滤要模糊的，这里一样模糊 */
function Thumb({ element }: { element: FeedElement }) {
  const blurred = useContentTreatment(element.id, element) === 'Blur';
  return <AppImage source={element.image} style={styles.thumb} contentFit="cover" blurRadius={blurred ? CONTENT_BLUR_RADIUS : 0} />;
}

export function SharedPost({ me, post }: { me: CommentUser | null; post: SharedPostContent }) {
  const { author, excerpt, element } = post;
  return (
    <View style={styles.root} testID="post.ai.shared">
      <Avatar source={me?.avatar ?? null} size="smallPlus" seed={me?.id} />
      <View style={styles.card} accessible>
        {author ? (
          <View style={styles.author}>
            <Avatar source={author.avatar} size="miniPlus" seed={author.id} />
            <Text style={styles.name} numberOfLines={1}>
              {author.name}
            </Text>
            {author.username ? (
              <Text style={styles.handle} numberOfLines={1}>
                @{author.username}
              </Text>
            ) : null}
          </View>
        ) : null}
        {excerpt || element ? (
          <View style={styles.body}>
            <Text style={styles.text} numberOfLines={3}>
              {excerpt}
            </Text>
            {element ? <Thumb element={element} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { flexDirection: 'row', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.md },
  card: {
    flex: 1,
    minWidth: 0,
    gap: theme.spacing.xs,
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceControl,
  },
  author: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  name: { ...theme.typography.subtext1Bold, color: theme.colors.textPrimary, flexShrink: 1 },
  handle: { ...theme.typography.subtext1, color: theme.colors.textTertiary, flexShrink: 1 },
  body: { flexDirection: 'row', gap: theme.spacing.sm },
  text: { ...theme.typography.body, color: theme.colors.textPrimary, flex: 1 },
  thumb: { width: THUMB, height: THUMB, borderRadius: theme.borderRadius.xs, backgroundColor: theme.colors.surfaceCard },
}));
