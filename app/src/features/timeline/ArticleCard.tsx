/**
 * 时间线的文章卡片（本版自有，2026-12-22 用户要求）：封面 + 标题 + 开头几行，一整块圆角底，无描边；不铺全文和配图，点了进帖子页看全文。
 * 封面同主页文章列表（ArticleRow）：没设封面用第一张配图，纯文字文章没有图。
 */
import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import type { FeedElement } from '@quirk/data';
import type { TimelineCard } from '@quirk/data/models/timeline';
import { ARTICLE_COVER_ASPECT } from '../shared/timeline/cardLayout';
import { articleCover, MediaCell, TIMELINE_MEDIA_RADIUS } from '../shared/timeline/TimelineMedia';
import { articleExcerpt } from './articleExcerpt';

type Props = { element: FeedElement; card: TimelineCard; article: NonNullable<TimelineCard['article']>; width: number };

export function ArticleCard({ element, card, article, width }: Props) {
  const cover = articleCover(element, card);
  const excerpt = useMemo(() => articleExcerpt(article.title, card.text ?? ''), [article.title, card.text]);
  return (
    <View testID="timeline.articleCard" style={[styles.root, { width }]}>
      {cover ? <MediaCell key={cover.id} element={cover} width={width} height={width / ARTICLE_COVER_ASPECT} active={false} hideSound /> : null}
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={2}>
          {article.title}
        </Text>
        {excerpt ? (
          <Text style={styles.excerpt} numberOfLines={cover ? 2 : 4}>
            {excerpt}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { borderRadius: TIMELINE_MEDIA_RADIUS, overflow: 'hidden', backgroundColor: theme.colors.surfaceCard },
  text: { padding: theme.spacing.sm, gap: theme.spacing.xxs },
  title: { ...theme.typography.bodyBold, color: theme.colors.textPrimary },
  excerpt: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
}));
