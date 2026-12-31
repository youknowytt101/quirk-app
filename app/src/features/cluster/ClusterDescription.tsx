/**
 * 可折叠描述（m3279 ClusterDescription）：合集页头部的合集描述（m3278，只传 text）、
 * 认证 / 品牌主页大图里的简介（m3351，传 bio 的样式和「See more」后缀）共用。
 *
 * 逻辑：
 * - 先测量：一层绝对定位、透明的全文 Text（fullText）用 onTextLayout 拿分行；
 *   行数 ≤ 2（模块常量 2）→ full，直接显示全文；
 *   否则 collapsed：取前 numberOfLines（缺省 2）行的字符数，减去后缀长度再减 4（模块常量 4），截原文、trimEnd，
 *   显示「截断文字 + 后缀」（后缀缺省 ' ... ' + t('cluster.more') 小写），整段可点展开
 * - 展开 / 收起：expansion = isExpanded ? 1 : 0（reducedMotion 时直接取，否则 withSpring {duration 275, dampingRatio 1}）；
 *   外层高度 = 折叠高 + (全文高 − 折叠高) × expansion（两个高都量到才设），
 *   折叠文字透明度 1 − expansion、全文层透明度 expansion（测量中两者都是 0）；
 *   展开后全文层接管点按（pointerEvents auto），点它收起
 * - 文字变了重新测量
 *
 * 样式（m3279 StyleSheet）：wrapper { alignItems / alignSelf center、marginBottom spacing.lg、overflow hidden、relative、宽 100% }、
 * text { typography.subtext1、primary、居中 }、fullText { absolute、top / left / right 0 }、moreText { subtext1、primary }。
 * 调用方的 containerStyle / textStyle / moreTextStyle 叠在后面。
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, type LayoutChangeEvent, type StyleProp, type TextLayoutEvent, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, useReducedMotion, withSpring } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { MOTION_SPRING } from '../../theme/motion';

/** m3279 模块常量：超过这么多行才折叠 */
const MAX_FULL_LINES = 2;
/** m3279 模块常量：截断时多让出的字符 */
const SUFFIX_EXTRA_CHARS = 4;
/** m3279 EXPANSION_SPRING_CONFIG */
const EXPANSION_SPRING_CONFIG = MOTION_SPRING.settle;

type LayoutState =
  { kind: 'measuring'; sourceText: string } | { kind: 'full'; sourceText: string } | { kind: 'collapsed'; sourceText: string; collapsedText: string };

type Props = {
  text: string;
  numberOfLines?: number;
  collapsedTextSuffix?: string;
  containerStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  moreTextStyle?: StyleProp<TextStyle>;
};

/** m3279 getVisibleTextLength + getCollapsedText */
export function getCollapsedText(text: string, lineTexts: readonly string[], numberOfLines: number, suffix: string): string {
  const visible = lineTexts.slice(0, numberOfLines).reduce((sum, line) => sum + line.length, 0);
  return text.slice(0, Math.max(0, visible - suffix.length - SUFFIX_EXTRA_CHARS)).trimEnd();
}

export function ClusterDescription({ text, numberOfLines, collapsedTextSuffix, containerStyle, textStyle, moreTextStyle }: Props) {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const suffix = collapsedTextSuffix ?? ` ... ${t('cluster.more').toLowerCase()}`;
  const lines = numberOfLines ?? MAX_FULL_LINES;

  const [layout, setLayout] = useState<LayoutState>({ kind: 'measuring', sourceText: text });
  const [isExpanded, setIsExpanded] = useState(false);
  const [collapsedHeight, setCollapsedHeight] = useState<number | null>(null);
  const [fullHeight, setFullHeight] = useState<number | null>(null);

  // 文字变了重新测量、收起。不能放 useEffect：挂载时 effect 可能晚于 onTextLayout / onLayout 才跑，
  // 会把刚量好的结果清回 measuring，而文字没变就不会再回调（品牌页简介就此一直透明）。
  const [prevText, setPrevText] = useState(text);
  if (prevText !== text) {
    setPrevText(text);
    setLayout({ kind: 'measuring', sourceText: text });
    setIsExpanded(false);
    setCollapsedHeight(null);
    setFullHeight(null);
  }

  const current: LayoutState = layout.sourceText === text ? layout : { kind: 'measuring', sourceText: text };
  const isMeasuring = current.kind === 'measuring';
  const isCollapsible = current.kind === 'collapsed';

  // 原 ClusterDescriptionTsx1
  const expansion = useDerivedValue(() => {
    const target = isExpanded ? 1 : 0;
    return reducedMotion ? target : withSpring(target, EXPANSION_SPRING_CONFIG);
  }, [isExpanded, reducedMotion]);
  // 原 ClusterDescriptionTsx2
  const wrapperAnimatedStyle = useAnimatedStyle(() => {
    if (collapsedHeight == null || fullHeight == null) return {};
    return { height: collapsedHeight + (fullHeight - collapsedHeight) * expansion.get() };
  }, [collapsedHeight, fullHeight]);
  // 原 ClusterDescriptionTsx3 / Tsx4
  const collapsedOpacityStyle = useAnimatedStyle(() => ({ opacity: isMeasuring ? 0 : 1 - expansion.get() }), [isMeasuring]);
  const fullOpacityStyle = useAnimatedStyle(() => ({ opacity: isMeasuring ? 0 : expansion.get() }), [isMeasuring]);

  // 原 t4：只在测量中、没展开时收分行
  const onFullTextLayout = (e: TextLayoutEvent) => {
    if (isExpanded) return;
    if (current.kind !== 'measuring' && current.sourceText === text) return;
    const lineTexts = e.nativeEvent.lines.map((l) => l.text);
    if (lineTexts.length <= MAX_FULL_LINES) {
      setLayout({ kind: 'full', sourceText: text });
      return;
    }
    setLayout({ kind: 'collapsed', sourceText: text, collapsedText: getCollapsedText(text, lineTexts, lines, suffix) });
  };

  const toggle = isCollapsible ? () => setIsExpanded((v) => !v) : undefined;

  return (
    <Animated.View testID="cluster-description" pointerEvents="box-none" style={[styles.wrapper, containerStyle, wrapperAnimatedStyle]}>
      <Animated.Text
        testID="cluster-description-text"
        accessible={isCollapsible}
        accessibilityRole={isCollapsible ? 'button' : undefined}
        style={[styles.text, textStyle, collapsedOpacityStyle]}
        numberOfLines={lines}
        ellipsizeMode="tail"
        onLayout={(e: LayoutChangeEvent) => setCollapsedHeight(e.nativeEvent.layout.height)}
        onPress={isCollapsible && !isExpanded ? toggle : undefined}
      >
        {current.kind === 'collapsed' ? (
          <>
            {current.collapsedText}
            <Text testID="cluster-description-more" style={[styles.moreText, moreTextStyle]}>
              {suffix}
            </Text>
          </>
        ) : (
          text
        )}
      </Animated.Text>
      {current.kind !== 'full' ? (
        <Animated.View
          testID="cluster-description-full"
          style={[styles.fullText, fullOpacityStyle]}
          pointerEvents={isExpanded ? 'auto' : 'none'}
          onLayout={(e: LayoutChangeEvent) => setFullHeight(e.nativeEvent.layout.height)}
        >
          <Text
            testID="cluster-description-measure"
            accessible={isExpanded}
            accessibilityRole={isExpanded ? 'button' : undefined}
            style={[styles.text, textStyle]}
            onTextLayout={onFullTextLayout}
            onPress={isExpanded ? toggle : undefined}
          >
            {text}
          </Text>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme) => ({
  wrapper: {
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: theme.spacing.lg,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  text: {
    ...theme.typography.subtext1,
    color: theme.colors.textPrimary,
    textAlign: 'center',
  },
  fullText: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  moreText: {
    ...theme.typography.subtext1,
    color: theme.colors.textPrimary,
  },
}));
