/**
 * 元素描述（m2683 ElementDescription）。2026-12-24 起只有图片页 / 视频页画面左下角用（media/MediaCaption），颜色固定深色。
 *
 * - 文案是元素的 AI 生成说明（m1725 getElementGeneratedCaptionText），`<n>…</n>` 标出的词渲染成可点的小胶囊（标签），
 *   点了交给 onTagPress(标签文字)（元素页：进全局搜索，m2653 t42）
 * - 先在透明测量层里排一遍（m2684 useCollapsedCaptionTokens），测完才显示：
 *   放得下两行 → 全文；放不下 → 前 N 个 token + 「 ... more」（t('cluster.more') 转小写）
 * - 点「more」只调 onExpandPress：全文由外面换成 ElementDescriptionFull 显示（限高滚动 + 收起）
 * - 【本版 2026-12-24】没露全的点哪里都是展开，露全的点了没反应
 * - 测量期间（没测完）可见层什么都不渲染，避免先出全文再缩回两行
 *
 * 样式（m2683 StyleSheet）：
 * - wrapper：占满宽、左对齐（2026-12-24，画面左下角，上面是作者名；参考版居中、最宽 75%）
 * - textContainer：row、wrap、交叉轴居中、rowGap spacing.xxs
 * - text：typography.body、colors.textPrimary（浮在画面上，灰字看不清，2026-12-24）；moreText：同字体、colors.textLink，同时间线「显示更多」
 * - highlight（标签胶囊）：底 colors.surfacePage、0.5 colors.border 边、圆角 borderRadius.xs、dropShadow shadows.raised、
 *   左右外边距 2、内边距左右 6 上下 1（2026-12-05 抽成 TopicChip，正文里的 #话题 也画成它，见 captionTokens）
 * - measureContainer：absolute、left / right 0、opacity 0
 * 【本版 2026-11-26】文案多是 X 帖子原文（带换行、中文）：换行渲染成强制换行（连续换行不留空行），中日韩字符逐字成 token
 * （captionTokens），行距统一由 rowGap 控制；参考版文案是 AI 生成的英文单段话，没有这两种情况
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { darkTheme } from '@quirk/tokens/theme';
import { StyleSheet } from 'react-native-unistyles';

import { MEASURE_SUFFIX_KEY, createCaptionTokens, isWhitespaceToken, parseCaptionSegments, type CaptionToken } from './captionTokens';
import { TopicChip } from './TopicChip';
import { useCollapsedCaptionTokens } from './useCollapsedCaptionTokens';

/** 只露两行，长帖子（几千字）不用全拿去逐字量；截掉的部分一定在两行以外 */
const SOURCE_MAX = 400;

type Props = {
  text: string | null | undefined;
  onTagPress?: (tag: string) => void;
  onExpandPress?: () => void;
};

export function ElementDescription({ text, onTagPress, onExpandPress }: Props) {
  const { t } = useTranslation();
  // m1725 getElementGeneratedCaptionText 先 trim
  const source = (text?.trim() ?? '').slice(0, SOURCE_MAX);
  const tokens = useMemo(() => createCaptionTokens(parseCaptionSegments(source)), [source]);
  const suffix = useMemo(() => ` ... ${t('cluster.more').toLowerCase()}`, [t]);
  const { collapsedTokens, isOverflowing, isMeasurementReady, measurementTokens, measurementIncludesSuffix, measurementRenderKey, onMeasureItemLayout } =
    useCollapsedCaptionTokens({ tokens, suffix });

  if (source.length === 0 || tokens.length === 0) return null;

  const showCollapsed = isMeasurementReady && isOverflowing;
  const showMeasurement = !isMeasurementReady;
  const showFull = isMeasurementReady && !isOverflowing;

  // 原 t2：可见层的 token
  const renderToken = (token: CaptionToken, mode: 'full' | 'collapsed') => {
    const key = `${mode}-${token.key}`;
    if (token.isBreak) return <View key={key} style={LINE_BREAK_STYLE} />;
    if (!token.isTag) {
      return (
        <Text key={key} style={styles.text}>
          {token.text}
        </Text>
      );
    }
    return <TopicChip key={key} text={token.text} textStyle={styles.chipText} onPress={onTagPress ? () => onTagPress(token.text) : undefined} />;
  };

  // 原 t3：测量层的 token（只给非空白 token 挂 onLayout）
  const renderMeasureToken = (token: CaptionToken) => {
    const key = `${measurementRenderKey}-${token.key}`;
    const measured = !isWhitespaceToken(token);
    const onLayout = measured ? (e: Parameters<typeof onMeasureItemLayout>[1]) => onMeasureItemLayout(token.key, e) : undefined;
    if (token.isBreak) return <View key={key} style={LINE_BREAK_STYLE} />;
    if (!token.isTag) {
      return (
        <Text key={key} style={styles.text} onLayout={onLayout}>
          {token.text}
        </Text>
      );
    }
    return <TopicChip key={key} text={token.text} textStyle={styles.chipText} onLayout={onLayout} />;
  };

  return (
    <View style={styles.wrapper}>
      {showCollapsed ? (
        <Pressable accessibilityRole="button" style={styles.textContainer} onPress={onExpandPress}>
          {collapsedTokens.map((token) => renderToken(token, 'collapsed'))}
          <Text style={styles.moreText}>{suffix}</Text>
        </Pressable>
      ) : showFull ? (
        <View style={styles.textContainer}>{tokens.map((token) => renderToken(token, 'full'))}</View>
      ) : null}
      {showMeasurement ? (
        <View pointerEvents="none" style={styles.measureContainer}>
          <View style={styles.textContainer}>
            {measurementTokens.map(renderMeasureToken)}
            {measurementIncludesSuffix ? (
              <Text key={`${measurementRenderKey}-${MEASURE_SUFFIX_KEY}`} style={styles.moreText} onLayout={(e) => onMeasureItemLayout(MEASURE_SUFFIX_KEY, e)}>
                {suffix}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * 换行 token（本版，X 帖子文案带换行）：占满一行宽、高 0 的 View，把后面的词挤到下一行。
 * 它自己算一行，上下各有一个 rowGap（spacing.xxs 4）：marginTop −4 抵掉一个，换行处的间距和普通行距一样；连续换行不留空行
 */
const LINE_BREAK_STYLE = { width: '100%', height: 0, marginTop: -4 } as const;

const styles = StyleSheet.create((theme) => ({
  chipText: { color: darkTheme.colors.textPrimary },
  wrapper: {
    position: 'relative',
    width: '100%',
  },
  textContainer: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: theme.spacing.xxs,
  },
  text: {
    ...theme.typography.body,
    color: darkTheme.colors.textPrimary,
  },
  moreText: {
    ...theme.typography.body,
    color: darkTheme.colors.textLink,
  },
  measureContainer: {
    left: 0,
    opacity: 0,
    position: 'absolute',
    right: 0,
  },
}));
