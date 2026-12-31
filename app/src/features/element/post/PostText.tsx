/**
 * 帖子页的正文（本版自有，2026-12-22）：整段显示不折叠，网址 / #话题 / @用户名可点（同时间线正文，shared/timeline/noteLinks）。
 * large：没有媒体的短文字帖用大一号的字（isShortText）。
 */
import { useMemo } from 'react';
import { Text } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { parseNote, type NoteLink, type NoteMention } from '../../shared/timeline/noteLinks';

const SHORT_TEXT_MAX = 140;
const SHORT_TEXT_LINES = 5;

/** 短文字帖：字少、换行也少，放大也不会撑满一屏 */
export const isShortText = (text: string) => [...text].length <= SHORT_TEXT_MAX && text.split('\n').length <= SHORT_TEXT_LINES;

type Props = {
  text: string;
  mentions?: readonly NoteMention[];
  large?: boolean;
  onOpenLink: (link: NoteLink) => void;
};

export function PostText({ text, mentions, large = false, onOpenLink }: Props) {
  const segments = useMemo(() => parseNote(text, mentions), [text, mentions]);
  return (
    <Text style={[styles.text, large ? styles.large : null]} selectable testID="post.text">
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
  );
}

const styles = StyleSheet.create((theme) => ({
  text: { ...theme.typography.bodyLarge, color: theme.colors.textPrimary },
  large: { ...theme.typography.bodyXLarge },
  link: { color: theme.colors.textLink },
}));
