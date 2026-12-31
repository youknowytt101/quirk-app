/**
 * 本版 2026-12-04：元素页正文展开后的全文（ElementDescription 收起态点「更多」后换成这个），原地向下展开（用户要求）。
 *
 * 图片页 / 视频页画面左下角的文案（media/MediaCaption），往上长，最高多少由外面的 ScrollView 限。
 * - 一整段 Text（话题 / 关键词是内嵌的 TopicChip 小标签、可点，2026-12-05 和收起态统一），不再一个字一个节点：长中文正文以前要上千个节点，排版慢
 * - 换行保留成段落（连续空行压成一个空行），左对齐，长文按段落读
 * - 末尾内嵌「收起」；点正文哪里都是收起（2026-12-24 用户定）
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';
import { darkTheme } from '@quirk/tokens/theme';
import { StyleSheet } from 'react-native-unistyles';

import { typography } from '@quirk/tokens/tokens';
import { parseCaptionSegments } from './captionTokens';
import { TopicChip } from './TopicChip';

/** 正文行高（行内话题标签按它定高度和下挪量） */

/** 换行保留成段落：行尾空白去掉，连续空行压成一个空行 */
const normalizeParagraphs = (text: string) =>
  text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

type Props = {
  text: string;
  onTagPress?: (tag: string) => void;
  onCollapse: () => void;
};

export function ElementDescriptionFull({ text, onTagPress, onCollapse }: Props) {
  const { t } = useTranslation();
  const segments = useMemo(() => parseCaptionSegments(normalizeParagraphs(text)), [text]);
  return (
    <Pressable style={styles.wrapper} onPress={onCollapse} accessibilityRole="button">
      <Text style={styles.text}>
        {segments.map((segment) =>
          segment.isTag ? (
            <TopicChip
              key={segment.start}
              textStyle={styles.chipText}
              inlineLineHeight={typography.body.lineHeight}
              text={segment.text}
              onPress={onTagPress ? () => onTagPress(segment.text) : undefined}
            />
          ) : (
            segment.text
          ),
        )}
        <Text style={styles.collapse} onPress={onCollapse}>
          {`  ${t('element.collapseDescription')}`}
        </Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  chipText: { color: darkTheme.colors.textPrimary },
  wrapper: { width: '100%' },
  text: {
    ...theme.typography.body,
    color: darkTheme.colors.textPrimary,
  },
  collapse: {
    ...theme.typography.body,
    color: darkTheme.colors.textLink,
  },
}));
