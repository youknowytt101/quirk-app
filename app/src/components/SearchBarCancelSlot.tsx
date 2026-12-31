/**
 * 搜索框右侧的 Cancel 槽（m2256 SearchBar 的 cancelSlot / cancelButtonContent / cancelMeasureContainer）。
 *
 * 参考版：
 * - cancelWidth 是 useState(0)，由一个透明、绝对定位的测量层 onLayout 得到（Math.ceil(宽) + 2，只在 > 0 且变了时写）
 * - cancelSlot(isActive, cancelWidth, gap)：width = isActive ? cancelWidth + gap : 0，overflow visible，
 *   transitionProperty ['width']、150ms ease-in-out
 * - cancelButtonContent(isActive, cancelWidth)：absolute 贴右、width = cancelWidth，
 *   translateX = isActive ? 0 : cancelWidth + spacing.xxl，opacity isActive ? 1 : 0，transitionProperty ['transform', 'opacity']
 * CSS transition 作用在最终样式值上：所以测到宽度那一刻（0 → 宽）槽宽也是 150ms 过渡展开，搜索框同步收窄，
 * 不是瞬间跳变。参考版录屏里 Cancel 在展开过程中按省略号逐步长出（. → .. → 取消），所以内容宽也随之过渡。
 *
 * 本版的 gap 并进了按钮的 paddingLeft（17，量自设计参考），测量层与可见按钮同样式，所以槽宽 = 测得宽。
 */
import { useState } from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from './CustomPressable';
import { MOTION_DURATION, MOTION_EASING } from '../theme/motion';

/** m2256 _closure0_slot9 = 150，transitionTimingFunction 'ease-in-out'（CSS 定义 cubic-bezier(0.42, 0, 0.58, 1)） */
export const SEARCH_CANCEL_TRANSITION_MS = MOTION_DURATION.base;
const CSS_EASE_IN_OUT = MOTION_EASING.standard;

type Props = {
  /** 原 isActive（showCancelButton && 聚焦 / 外部传入） */
  active: boolean;
  label: string;
  onPress: () => void;
  textStyle?: StyleProp<TextStyle>;
};

export function SearchBarCancelSlot({ active, label, onPress, textStyle }: Props) {
  const { theme } = useUnistyles();
  const [cancelWidth, setCancelWidth] = useState(0);
  const timing = { duration: SEARCH_CANCEL_TRANSITION_MS, easing: CSS_EASE_IN_OUT };
  const slotWidth = useDerivedValue(() => withTiming(active ? cancelWidth : 0, timing));
  const contentWidth = useDerivedValue(() => withTiming(cancelWidth, timing));
  const contentOpacity = useDerivedValue(() => withTiming(active ? 1 : 0, timing));
  const contentTranslateX = useDerivedValue(() => withTiming(active ? 0 : cancelWidth + theme.spacing.xl, timing));
  const slotStyle = useAnimatedStyle(() => ({ width: slotWidth.get() }));
  const contentStyle = useAnimatedStyle(() => ({
    width: contentWidth.get(),
    opacity: contentOpacity.get(),
    transform: [{ translateX: contentTranslateX.get() }],
  }));

  return (
    <>
      <Animated.View style={[styles.slot, slotStyle]} pointerEvents={active ? 'auto' : 'none'}>
        <Animated.View style={[styles.content, contentStyle]}>
          <CustomPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.button}>
            <Text numberOfLines={1} style={[styles.text, textStyle]}>
              {label}
            </Text>
          </CustomPressable>
        </Animated.View>
      </Animated.View>
      {/* 原 cancelMeasureContainer：量 Cancel 宽度（透明、绝对定位） */}
      <View style={styles.measure} pointerEvents="none">
        <View style={styles.button} onLayout={(e) => setCancelWidth(Math.ceil(e.nativeEvent.layout.width))}>
          <Text numberOfLines={1} style={[styles.text, textStyle]}>
            {label}
          </Text>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  slot: {
    alignSelf: 'stretch',
    overflow: 'visible',
    flexShrink: 0,
  },
  content: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    zIndex: 1,
  },
  // m2256 cancelSlot 宽 = 文字宽 + 间距，按设计参考量：离搜索框 17、离右边 2
  button: {
    height: '100%',
    justifyContent: 'center',
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.xxxs,
  },
  measure: {
    position: 'absolute',
    opacity: 0,
  },
  text: {
    ...theme.typography.subtext1Medium,
    color: theme.colors.textPrimary,
    includeFontPadding: false,
  },
}));
