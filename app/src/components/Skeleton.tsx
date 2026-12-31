/**
 * 骨架块（m2466 Skeleton，worklet 源码 work/data/worklets/app/Skeleton.tsx__m2466.js）。
 *
 * - 容器：overflow hidden；宽默认 '100%'、高默认 20；底 colors.surfaceCard；
 *   圆角：variant 'rounded-square'（默认）= borderRadius.sm，'circular' = 9999，传 borderRadius 则用传入值
 * - 闪光条：absolute、top 0、left 0、高 100%、宽 = 屏宽 × 0.5，圆角同容器；
 *   里面横向 LinearGradient：白色透明度 0 / 0.08 / 0.2 / 0.08 / 0，locations 0 / 0.25 / 0.5 / 0.75 / 1
 * - 动画（SkeletonTsx1）：translateX = interpolate(shimmer, [0, 1], [-闪光宽, 屏宽 + 闪光宽], CLAMP)
 * - shimmer 是**模块级共享**的进度值：第一个带动画的骨架挂载时置 0 再
 *   withRepeat(withTiming(1, { duration: 1700 }), -1)；引用计数归零（全部卸载）时 cancelAnimation（原 unmountShimmer）。
 *   所以同屏所有骨架的闪光步调一致。animated false 时不挂闪光层。
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { View, useWindowDimensions, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Extrapolation, cancelAnimation, interpolate, makeMutable, useAnimatedStyle, withRepeat, withTiming } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

const SHIMMER_DURATION_MS = 1700;
const SHIMMER_COLORS = [
  'rgba(255, 255, 255, 0)',
  'rgba(255, 255, 255, 0.08)',
  'rgba(255, 255, 255, 0.2)',
  'rgba(255, 255, 255, 0.08)',
  'rgba(255, 255, 255, 0)',
] as const;
const SHIMMER_LOCATIONS = [0, 0.25, 0.5, 0.75, 1] as const;

const shimmer = makeMutable(0);
let mountedShimmers = 0;
let shimmerRunning = false;

function mountShimmer() {
  mountedShimmers += 1;
  if (shimmerRunning) return;
  shimmer.set(0);
  shimmer.set(withRepeat(withTiming(1, { duration: SHIMMER_DURATION_MS }), -1));
  shimmerRunning = true;
}

function unmountShimmer() {
  mountedShimmers -= 1;
  if (mountedShimmers <= 0) {
    mountedShimmers = 0;
    cancelAnimation(shimmer);
    shimmerRunning = false;
  }
}

export function Skeleton({
  width = '100%',
  height = 20,
  borderRadius,
  variant = 'rounded-square',
  animated = true,
  style,
}: {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
  variant?: 'rounded-square' | 'circular';
  animated?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useUnistyles();
  const { width: screenWidth } = useWindowDimensions();
  const shimmerWidth = screenWidth * 0.5;

  useEffect(() => {
    if (!animated) return undefined;
    mountShimmer();
    return unmountShimmer;
  }, [animated]);

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(shimmer.get(), [0, 1], [-shimmerWidth, screenWidth + shimmerWidth], Extrapolation.CLAMP),
      },
    ],
  }));

  const radius = borderRadius ?? (variant === 'circular' ? 9999 : theme.borderRadius.sm);

  return (
    <View style={[styles.container, { width, height, borderRadius: radius, backgroundColor: theme.colors.surfaceCard }, style]}>
      {animated ? (
        <Animated.View testID="skeleton-shimmer" style={[styles.shimmer, { borderRadius: radius, width: shimmerWidth }, shimmerStyle]}>
          <LinearGradient colors={SHIMMER_COLORS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} locations={SHIMMER_LOCATIONS} style={styles.gradient} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create(() => ({
  container: { overflow: 'hidden', position: 'relative' },
  shimmer: { position: 'absolute', top: 0, left: 0, height: '100%' },
  gradient: { width: '100%', height: '100%' },
}));
