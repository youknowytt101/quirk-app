/**
 * 帖子页的文章排版（本版自有，2026-12-22，X 长文）：标题、分段正文，配图穿插在原来的位置。封面由帖子页画在作者上面（ArticleCover）。
 * 配图是帖子里的元素：拿不到的（被删、看不见）跳过；没排进正文的几张放在最后，不丢。
 */
import { Fragment } from 'react';
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import type { FeedElement } from '@quirk/data';
import type { PostArticle as Article, PostArticleBlock } from '@quirk/data/models/post';
import type { NoteLink } from '../../shared/timeline/noteLinks';
import { PostMedia } from '../../shared/timeline/PostMedia';
import { PostText } from './PostText';

type MediaProps = {
  width: number;
  inset: number;
  listKey: string;
  onOpen: (element: FeedElement) => void;
  onLongPress: (element: FeedElement) => void;
};

/** 文章里的图各画各的，不进轮播 */
const alone = (element: FeedElement): FeedElement => ({ ...element, mediaCount: 1 });

export function PostArticle({
  article,
  members,
  onOpenLink,
  ...media
}: MediaProps & { article: Article; members: FeedElement[]; onOpenLink: (link: NoteLink) => void }) {
  const byId = new Map(members.map((el) => [el.id, el]));
  const placed = new Set([article.coverElementId, ...article.blocks.map((b) => b.elementId)]);
  const rest = members.filter((el) => !placed.has(el.id));
  const numbers = listNumbers(article.blocks);
  return (
    <View style={styles.root} testID="post.article">
      <Text style={[styles.title, styles.inset]} selectable accessibilityRole="header">
        {article.title}
      </Text>
      {article.blocks.map((block, i) => (
        <Fragment key={i}>{renderBlock(block, numbers[i]!)}</Fragment>
      ))}
      {rest.map((el) => (
        <PostMedia key={el.id} elements={[alone(el)]} {...media} />
      ))}
    </View>
  );

  function renderBlock(block: PostArticleBlock, number: number) {
    if (block.type === 'MEDIA') {
      const element = block.elementId ? byId.get(block.elementId) : undefined;
      return element ? <PostMedia elements={[alone(element)]} {...media} /> : null;
    }
    const text = block.text ?? '';
    switch (block.type) {
      case 'HEADING':
        return (
          <Text style={[styles.heading, styles.inset]} selectable accessibilityRole="header">
            {text}
          </Text>
        );
      case 'QUOTE':
        return (
          <View style={[styles.inset, styles.quote]}>
            <PostText text={text} onOpenLink={onOpenLink} />
          </View>
        );
      case 'CODE':
        return (
          <View style={styles.inset}>
            <Text style={styles.code} selectable>
              {text}
            </Text>
          </View>
        );
      case 'BULLET':
      case 'NUMBER':
        return (
          <View style={[styles.inset, styles.listItem]}>
            <Text style={styles.marker}>{block.type === 'NUMBER' ? `${number}.` : '•'}</Text>
            <View style={styles.listText}>
              <PostText text={text} onOpenLink={onOpenLink} />
            </View>
          </View>
        );
      default:
        return (
          <View style={styles.inset}>
            <PostText text={text} onOpenLink={onOpenLink} />
          </View>
        );
    }
  }
}

/** 有序列表每一项的序号：连着的 NUMBER 段从 1 数 */
function listNumbers(blocks: readonly PostArticleBlock[]): number[] {
  let n = 0;
  return blocks.map((b) => (n = b.type === 'NUMBER' ? n + 1 : 0));
}

/** 封面：文章顶上，作者上面 */
export function ArticleCover({ article, members, ...media }: MediaProps & { article: Article; members: FeedElement[] }) {
  const cover = members.find((el) => el.id === article.coverElementId);
  return cover ? <PostMedia elements={[alone(cover)]} {...media} /> : null;
}

const styles = StyleSheet.create((theme) => ({
  root: { gap: theme.spacing.md },
  inset: { marginHorizontal: theme.spacing.md },
  title: { ...theme.typography.title3, color: theme.colors.textPrimary },
  heading: { ...theme.typography.headline2, color: theme.colors.textPrimary, marginTop: theme.spacing.xs },
  quote: { paddingLeft: theme.spacing.sm, borderLeftWidth: 3, borderLeftColor: theme.colors.border },
  code: {
    ...theme.typography.code,
    color: theme.colors.textPrimary,
    backgroundColor: theme.colors.surfaceCard,
    borderRadius: theme.borderRadius.sm,
    padding: theme.spacing.sm,
    overflow: 'hidden',
  },
  listItem: { flexDirection: 'row', gap: theme.spacing.xs },
  marker: { ...theme.typography.bodyLarge, color: theme.colors.textTertiary, minWidth: 18, fontVariant: ['tabular-nums'] },
  listText: { flex: 1, minWidth: 0 },
}));
