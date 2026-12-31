/**
 * 文章列表的一行（本版自有，2026-12-22 用户要求主页加「文章」标签页）：左边标题 + 正文开头 + 时间，右边封面小图（没有封面就不留位置）。
 */
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { gridThumbnailSource } from '@quirk/core/imageUrl';
import type { FeedElement } from '@quirk/data';
import { useTimelineCard } from '@quirk/data/queries/timelineCards';
import { AppImage } from '../../components/AppImage';
import { CustomPressable } from '../../components/CustomPressable';
import { CONTENT_BLUR_RADIUS, useContentTreatment } from '../shared/tiles/useContentTreatment';
import { articleExcerpt } from './articleExcerpt';
import { usePostTime } from './postTime';

const COVER = 96;

type Props = { element: FeedElement; onPress: (element: FeedElement) => void; onLongPress: (element: FeedElement) => void };

export function ArticleRow({ element, onPress, onLongPress }: Props) {
  const card = useTimelineCard(element.id);
  const postedAt = usePostTime(card?.createdAt);
  const coverId = card?.article?.coverElementId;
  // 没设封面就用第一张配图；纯文字文章没有图
  const cover = element.text ? null : (card?.groupMembers.find((el) => el.id === coverId) ?? element);
  const blurred = useContentTreatment(cover?.id ?? element.id, cover ?? {}) === 'Blur';
  const title = card?.article?.title;
  const excerpt = title != null ? articleExcerpt(title, card?.text ?? '') : (card?.text ?? element.text?.body);
  return (
    <CustomPressable testID="profile.article" haptics={false} style={styles.row} onPress={() => onPress(element)} onLongPress={() => onLongPress(element)}>
      <View style={styles.text}>
        {title != null ? (
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
        ) : null}
        <Text style={styles.excerpt} numberOfLines={2}>
          {excerpt ?? ''}
        </Text>
        <Text style={styles.time}>{postedAt ?? ' '}</Text>
      </View>
      {cover ? (
        <AppImage source={gridThumbnailSource(cover.image)} style={styles.cover} contentFit="cover" blurRadius={blurred ? CONTENT_BLUR_RADIUS : 0} />
      ) : null}
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  row: { flexDirection: 'row', gap: theme.spacing.md, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, minHeight: COVER },
  text: { flex: 1, minWidth: 0, gap: theme.spacing.xxs },
  title: { ...theme.typography.bodyBold, color: theme.colors.textPrimary },
  excerpt: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  time: { ...theme.typography.subtext2, color: theme.colors.textTertiary, marginTop: 'auto' },
  cover: { width: COVER, height: COVER, borderRadius: theme.borderRadius.sm, backgroundColor: theme.colors.surfaceCard },
}));
