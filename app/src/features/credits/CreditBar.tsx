/**
 * 积分进度条（2026-12-23，DESIGN.md 3.5、docs/PAYWALL_PLAN.md 2.2）：侧边栏积分卡 6 高，我的积分 8 高。
 * 画的是用掉的（2026-12-24 用户定）：没用时是空的，用多少涨多少，涨满就是用完了。只有一种颜色：actionPrimary 填用掉的比例，剩下的是轨道色。
 * 宽度变化用 slow 过渡；第一次出现直接到位。
 */
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { MOTION_DURATION, MOTION_EASING } from '../../theme/motion';

export function CreditBar({ used, total, height = 8 }: { used: number; total: number; height?: number }) {
  const fraction = total > 0 ? Math.min(1, Math.max(0, used / total)) : 0;
  const width = useSharedValue(fraction);
  useEffect(() => {
    width.set(withTiming(fraction, { duration: MOTION_DURATION.slow, easing: MOTION_EASING.standard }));
  }, [fraction, width]);
  const animated = useAnimatedStyle(() => ({ width: `${width.get() * 100}%` }));
  return (
    <View style={[styles.track, { height }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[styles.fill, animated]} />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  track: { overflow: 'hidden', borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.surfaceTrack },
  fill: { height: '100%', borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.actionPrimary },
}));
