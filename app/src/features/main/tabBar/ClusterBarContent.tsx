/**
 * 动态栏的合集操作内容（m2197 UserClusterActionTabBarContent）。
 * - container：row、居中、paddingHorizontal 16
 * - 每个按钮竖排：图标 24 + 文字（typography.subtext2Medium），按设计参考量，
 *   四个按钮等分（1080×2400 的截图上每个 163px = 62dp，四个加左右 16 内距正好
 *   TAB_BAR_CLUSTER_USER_WIDTH 280）
 * - disabled 时整个按钮降透明度
 * - organize 变体（m2190 inlineContainer + m2192 ClusterTabAction）：左右内距 xxs 4；
 *   文字 captionPlus tertiary；禁用时整块 0.5、文字和图标再各 0.5
 */
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { CustomPressable } from '../../../components/CustomPressable';
import type { ClusterBarAction } from '../../../state/tabBarStore';
import { MOTION_DURATION } from '../../../theme/motion';

/** m1747 BAR_CONTENT_SHOW_DURATION */
const CONTENT_SHOW_DURATION = MOTION_DURATION.base;

export function ClusterBarContent({ actions, variant = 'cluster' }: { actions: ClusterBarAction[]; variant?: 'cluster' | 'organize' }) {
  const organize = variant === 'organize';
  // 淡入由 DynamicBar 的内容层统一做（m2063 useContentAnimation），这里保持不透明
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: CONTENT_SHOW_DURATION });
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={[styles.container, organize ? styles.containerOrganize : null, animatedStyle]}>
      {actions.map((action) => (
        <CustomPressable
          key={action.key}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          accessibilityState={action.disabled ? { disabled: true } : {}}
          disabled={action.disabled}
          onPress={action.onPress}
          style={[styles.action, action.disabled ? (organize ? styles.half : styles.actionDisabled) : null]}
        >
          <View style={[styles.icon, organize && action.disabled ? styles.half : null]}>{action.icon}</View>
          <Text style={[styles.label, organize ? styles.labelOrganize : null, organize && action.disabled ? styles.half : null]} numberOfLines={1}>
            {action.label}
          </Text>
        </CustomPressable>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  action: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xxs,
  },
  actionDisabled: {
    opacity: 0.4,
  },
  containerOrganize: {
    paddingHorizontal: theme.spacing.xxs,
  },
  half: {
    opacity: 0.5,
  },
  labelOrganize: {
    ...theme.typography.subtext2Medium,
    color: theme.colors.textTertiary,
    textAlign: 'center',
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...theme.typography.subtext2Medium,
    color: theme.colors.textPrimary,
  },
}));
