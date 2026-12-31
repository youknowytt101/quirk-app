/**
 * 笔记 / 链接元素的文字渲染（网格卡片和元素页共用）。
 * 参考版文字元素卡片的模块没定位到，这里按主题里现成的 token 推断（待确认）：
 * - 卡片：elevated 底（同图片卡片占位色），内边距 md，链接显示域名用 textElementFeedHeading，
 *   笔记正文用 textElementFeedBody（m2683 ElementDescription 同用这组 token）
 * - 元素页：同样的文字放大居中显示，正文用 textElementBody
 */
import { useState } from 'react';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { typography } from '@quirk/tokens/tokens';
import type { ElementText } from '@quirk/data';

/** 格子里笔记正文最多几行；格子矮（三列）时按高度再减，不让居中的文字上下都被裁掉（2026-12-22） */
const NOTE_MAX_LINES = 8;
const NOTE_LINE_HEIGHT = typography.body.lineHeight;

function hostOf(url: string) {
  return url
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0];
}

export function TextElementView({ text, large = false }: { text: ElementText; large?: boolean }) {
  const { theme } = useUnistyles();
  const [height, setHeight] = useState<number | null>(null);
  const fitLines = height == null ? NOTE_MAX_LINES : Math.max(1, Math.floor((height - theme.spacing.md * 2) / NOTE_LINE_HEIGHT));
  return (
    <View style={[styles.container, large && styles.containerLarge]} onLayout={large ? undefined : (e) => setHeight(e.nativeEvent.layout.height)}>
      {text.kind === 'url' ? (
        <>
          <Text style={large ? styles.headingLarge : styles.heading} numberOfLines={2}>
            {hostOf(text.body)}
          </Text>
          <Text style={large ? styles.bodyLarge : styles.body} numberOfLines={large ? 4 : 2}>
            {text.body}
          </Text>
        </>
      ) : (
        <Text style={large ? styles.bodyLarge : styles.body} numberOfLines={large ? undefined : Math.min(NOTE_MAX_LINES, fitLines)}>
          {text.body}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    padding: theme.spacing.md,
    justifyContent: 'center',
    gap: theme.spacing.xxs,
    backgroundColor: theme.colors.surfaceCard,
  },
  containerLarge: { paddingHorizontal: theme.spacing.xl, alignItems: 'center', backgroundColor: 'transparent' },
  heading: { ...theme.typography.bodyBold, color: theme.colors.textPrimary },
  body: { ...theme.typography.body, color: theme.colors.textTertiary },
  headingLarge: { ...theme.typography.headline2, color: theme.colors.textPrimary, textAlign: 'center' },
  bodyLarge: { ...theme.typography.bodyLarge, color: theme.colors.textPrimary, textAlign: 'center' },
}));
