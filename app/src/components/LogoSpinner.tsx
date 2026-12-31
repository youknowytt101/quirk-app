/**
 * 对应m1319 LogoSpinner：Logo 持续匀速旋转。
 * 默认 size 18、一圈 1200ms、linear、无限重复。
 *
 * reduceMotion 一律 Never（2026-12-03）：这是「正在加载」的状态反馈，不是装饰。
 * Reanimated 默认 ReduceMotion.System，开了系统「移除动画」时 withRepeat 只跑一圈就停
 * （animation/repeat.ts：animation.reduceMotion 时第一圈结束直接 return true），
 * Logo 会钉在 360° 不动，看上去像界面卡住，分不清还在不在加载。
 */
import { useEffect } from 'react';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useUnistyles } from 'react-native-unistyles';
import type { StyleProp, ViewStyle } from 'react-native';

import { MOTION_EASING } from '../theme/motion';
import { Logo } from './icons/Logo';

export const LOGO_SPINNER_DEFAULT_SIZE = 18;
export const LOGO_SPINNER_DEFAULT_DURATION_MS = 1200;

export function LogoSpinner({
  size = LOGO_SPINNER_DEFAULT_SIZE,
  durationMs = LOGO_SPINNER_DEFAULT_DURATION_MS,
  tintColor,
  style,
}: {
  size?: number;
  durationMs?: number;
  tintColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useUnistyles();
  const rotation = useSharedValue(0);
  const color = tintColor ?? theme.colors.textPrimary;

  useEffect(() => {
    rotation.set(
      withRepeat(
        withTiming(360, { duration: durationMs, easing: MOTION_EASING.linear, reduceMotion: ReduceMotion.Never }),
        -1,
        false,
        undefined,
        ReduceMotion.Never,
      ),
    );
  }, [durationMs, rotation]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.get()}deg` }] }));

  return (
    <Animated.View style={[{ width: size, height: size, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }, animatedStyle, style]}>
      <Logo width={size} height={(size * 23) / 20} color={color} />
    </Animated.View>
  );
}
