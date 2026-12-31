/**
 * 对应m1227 CustomPressable：所有可点元素的基础。
 * 按下缩放到 targetScale（默认 0.97），松开回到 1，都是 withTiming 120ms；
 * haptics 开启时按下触发 ImpactFeedbackStyle.Light。没有透明度变化。
 *
 * Pressable 取自 react-native-gesture-handler 而不是 react-native（2026-12-03 统一）：
 * RN 自带的走 JS 响应者系统，键盘收起 / 面板改高度这类布局变化会在手势中途把响应者终止掉，
 * onPress 不触发——键盘开着时点面板里的按钮，第一下被吃掉，要点两次（模拟器上在选人页、选择受众实测）。
 * 手势库的版本由原生判定点击，不受布局变化影响。两者 props 一致，按压缩放和触感不变。
 * 网页版：按下以后页面滚过、或手指挪开超过 10，这次按压不触发长按和点击（拖动 / 下拉刷新时手势库可能收不到取消，见 pressScrollGuard.web）。
 */
import * as Haptics from 'expo-haptics';
import type { Ref } from 'react';
import type { StyleProp, ViewStyle, ViewInstance } from 'react-native';
import { Pressable, type PressableProps } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useHapticsEnabled } from '../state/preferences';
import { usePressScrollGuard } from './pressScrollGuard';
import { MOTION_DURATION } from '../theme/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const PRESS_DURATION_MS = MOTION_DURATION.fast;
export const DEFAULT_TARGET_SCALE = 0.97;

export type CustomPressableProps = Omit<PressableProps, 'style'> & {
  ref?: Ref<ViewInstance>;
  style?: StyleProp<ViewStyle>;
  haptics?: boolean;
  targetScale?: number;
};

export function CustomPressable({
  ref,
  style,
  haptics = true,
  targetScale = DEFAULT_TARGET_SCALE,
  onPressIn,
  onPressOut,
  onPress,
  onLongPress,
  children,
  ...rest
}: CustomPressableProps) {
  const scrollGuard = usePressScrollGuard();
  const scale = useSharedValue(1);
  const hapticsEnabled = useHapticsEnabled();
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <AnimatedPressable
      ref={ref}
      {...rest}
      style={[style, animatedStyle]}
      onPressIn={(e) => {
        scrollGuard.begin(e.nativeEvent.pageX, e.nativeEvent.pageY);
        scale.set(withTiming(targetScale, { duration: PRESS_DURATION_MS }));
        if (haptics && hapticsEnabled) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        }
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scrollGuard.end();
        scale.set(withTiming(1, { duration: PRESS_DURATION_MS }));
        onPressOut?.(e);
      }}
      onPress={
        onPress
          ? (e) => {
              if (scrollGuard.cancelled()) return;
              onPress(e);
            }
          : undefined
      }
      onLongPress={
        onLongPress
          ? (e) => {
              if (scrollGuard.cancelled()) return;
              onLongPress(e);
            }
          : undefined
      }
    >
      {children}
    </AnimatedPressable>
  );
}
