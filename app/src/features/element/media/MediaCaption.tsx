/**
 * 图片页 / 视频页画面上的作者名和文案（2026-12-24）：和时间线卡片、帖子页同一份文字（带译文），文章只写标题。
 * 点名字进主页；点文案展开、再点收起（本来就露全的点了没反应）。不从这里进帖子页（2026-12-24 用户定），走右上角菜单。
 */
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { requestTimelineCards, useTimelineCard } from '@quirk/data/queries/timelineCards';
import { useViewerId } from '@quirk/data/state/session';
import { darkTheme } from '@quirk/tokens/theme';
import { pushGlobalSearch } from '../../../state/globalSearchRequest';
import { usePostTranslation } from '../../shared/timeline/PostTranslation';
import { plainCaption } from '../comments/commentFormat';
import { ElementDescription } from '../ElementDescription';
import { ElementDescriptionFull } from '../ElementDescriptionFull';

type Props = {
  elementId: string;
  /** 展开后最多这么高，再长在里面滚 */
  maxHeight: number;
  onOpenProfile: (userId: string) => void;
};

export function MediaCaption({ elementId, maxHeight, onOpenProfile }: Props) {
  const viewerId = useViewerId();
  // 换了看的人缓存作废，重取
  useEffect(() => requestTimelineCards([elementId]), [elementId, viewerId]);
  const card = useTimelineCard(elementId);
  const translation = usePostTranslation(card);
  const [expanded, setExpanded] = useState(false);
  if (card == null) return null;
  const text = card.article?.title ?? translation?.text ?? plainCaption(card.text ?? undefined);
  const onTagPress = (tag: string) => pushGlobalSearch({ searchTerm: tag.trim(), resultTab: 'top' });

  return (
    <View style={styles.wrap}>
      <Text style={styles.author} numberOfLines={1} accessibilityRole="button" onPress={() => onOpenProfile(card.author.id)}>
        {card.author.name}
      </Text>
      {!text ? null : (
        <>
          {/* 展开时收起态只是藏起来、不卸：重挂要重新逐字量行数，量完之前是空的，收起时会闪一下。
              不用 display none：藏着时文字变了（译文晚到）要照样量得出来 */}
          <View
            pointerEvents={expanded ? 'none' : 'box-none'}
            importantForAccessibility={expanded ? 'no-hide-descendants' : 'auto'}
            aria-hidden={expanded}
            style={[styles.collapsed, expanded ? styles.hidden : null]}
          >
            <ElementDescription text={text} onTagPress={onTagPress} onExpandPress={() => setExpanded(true)} />
          </View>
          {expanded ? (
            <ScrollView style={[styles.collapsed, { maxHeight }]} nestedScrollEnabled>
              <ElementDescriptionFull text={text} onTagPress={onTagPress} onCollapse={() => setExpanded(false)} />
            </ScrollView>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  wrap: { gap: theme.spacing.xxs, alignItems: 'flex-start' },
  author: { ...theme.typography.bodyBold, color: darkTheme.colors.textPrimary },
  collapsed: { alignSelf: 'stretch' },
  hidden: { position: 'absolute', left: 0, right: 0, opacity: 0 },
}));
