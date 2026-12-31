/**
 * 话题 / 关键词小标签（2026-12-05 用户要求：话题标签统一成参考版元素描述里的标签样式）。
 * 形状照 m2683 ElementDescription 的 highlight：圆角 borderRadius.xs、左右外边距 2、内边距左右 6 上下 2；灰底 surfaceControl，没有描边和阴影（DESIGN.md）；文字 typography.body、colors.textPrimary。
 * 用在：元素页描述收起态（ElementDescription，flex 换行排）、展开全文（ElementDescriptionFull）和互动面板正文（PostText）——
 * 后两处嵌在一整段 Text 里（行内 View），所以可以单独传文字样式（字号跟着所在段落）。
 *
 * 行内用（传 inlineLineHeight = 所在段落的行高）：RN 把行内 View 的底边放在文字基线上，行框高度是段落固定的行高。
 * 标签比行高还高、或者只是往下挪，都会压到下一行、被裁掉（2026-12-05 模拟器上看到）。所以行内标签：
 * - 高度正好等于行高：不要上下内边距，字的行高 = 行高
 * - 往下挪「行框里基线下面那一段」：行框里字是上下居中的，这一段 = (行高 − 字高) / 2 + 下伸，字高 ≈ 字号 × (上伸 0.93 + 下伸 0.24)
 *   挪完标签正好盖住这一行的行框，和旁边的字同一条基线，不碰上下行
 */
import type { StyleProp, TextStyle } from 'react-native';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

/** 字体上伸 / 下伸占字号的比例（Inter 和系统中文字体都差不多这个数） */
const ASCENT_RATIO = 0.93;
const DESCENT_RATIO = 0.24;

export function TopicChip({
  text,
  onPress,
  textStyle,
  onLayout,
  inlineLineHeight,
}: {
  text: string;
  onPress?: () => void;
  /** 盖在默认文字样式上（行内用时跟着段落字号） */
  textStyle?: StyleProp<TextStyle>;
  /** 描述折叠测量层用 */
  onLayout?: React.ComponentProps<typeof View>['onLayout'];
  /** 嵌在 Text 里（行内 View）时传所在段落的行高，见文件头 */
  inlineLineHeight?: number;
}) {
  const { theme } = useUnistyles();
  let inline: { view: object; text: TextStyle } | null = null;
  if (inlineLineHeight != null) {
    const flat = StyleSheet.flatten([theme.typography.body, textStyle]) as TextStyle;
    const fontSize = flat.fontSize ?? theme.typography.body.fontSize;
    const shift = (inlineLineHeight - fontSize * (ASCENT_RATIO + DESCENT_RATIO)) / 2 + fontSize * DESCENT_RATIO;
    inline = {
      view: { paddingVertical: 0, transform: [{ translateY: Math.round(shift) }] },
      text: { lineHeight: inlineLineHeight },
    };
  }
  return (
    <View style={[styles.chip, inline?.view]} onLayout={onLayout}>
      <Text style={[styles.text, textStyle, inline?.text]} onPress={onPress}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  chip: {
    backgroundColor: theme.colors.surfaceControl,
    borderRadius: theme.borderRadius.xs,
    marginHorizontal: theme.spacing.xxxs,
    paddingHorizontal: theme.spacing.iconGap,
    paddingVertical: theme.spacing.xxxs,
  },
  text: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
  },
}));
