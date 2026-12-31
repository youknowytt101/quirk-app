/**
 * 分段选择（本版，2026-12-06 用户要求：内容过滤三选一改成滑块滑动，参考版是三个 Button 各自淡入淡出）。
 *
 * 仓库里没有现成的滑动分段控件，用的是已有效果的同一套做法：
 * - 滑块位置：一个 progress 共享值（= 选中下标）按 withTiming 200ms 过渡，滑块用 translateX 跟着走
 *   （同 ScrollableTopTabBar 指示条按进度插值；位置只走 transform 不改 left，见 PinBoardPanel 文件头）。
 *   200ms 和 Button（m1314）底色过渡同一时长
 * - 文字颜色：按「离 progress 多远」在 primary / inverted 之间 interpolateColor（同 ScrollableTopTabBar Tab、付费墙套餐卡）
 * - 每格是 CustomPressable：按下缩 0.97，和 Button 一样
 *
 * 外观：轨道 switchElevated 底、不描边、padding 2（2026-12-22 和 Segments 统一，之前是描边 1 surfaceBorder）；每格高 40、文字 buttonMedium；
 * 滑块底 primary。disabled 时滑块 primary 33% 透明（同 Button disabled primary），文字一律 primary，整组不可点。
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from './CustomPressable';
import { MOTION_DURATION } from '../theme/motion';

export type SegmentedOption<T extends string> = { value: T; label: string };

const SLIDE_DURATION_MS = MOTION_DURATION.base;
/** 轨道 padding */
const TRACK_INSET = 2;

type Props<T extends string> = {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
};

export function SegmentedControl<T extends string>({ options, value, onChange, disabled = false }: Props<T>) {
  const { theme } = useUnistyles();
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const progress = useSharedValue(index);
  const [trackWidth, setTrackWidth] = useState(0);
  const segmentWidth = trackWidth > 0 ? (trackWidth - TRACK_INSET * 2) / options.length : 0;

  useEffect(() => {
    progress.set(withTiming(index, { duration: SLIDE_DURATION_MS }));
  }, [index, progress]);

  const thumbColor = disabled ? theme.colors.actionPrimary + '33' : theme.colors.actionPrimary;
  const thumbStyle = useAnimatedStyle(() => ({
    opacity: segmentWidth > 0 ? 1 : 0,
    width: segmentWidth,
    transform: [{ translateX: progress.get() * segmentWidth }],
  }));

  return (
    <View style={styles.track} onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}>
      <Animated.View pointerEvents="none" style={[styles.thumb, { backgroundColor: thumbColor }, thumbStyle]} />
      {options.map((option, i) => (
        <CustomPressable
          key={option.value}
          haptics={false}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={option.label}
          accessibilityState={{ selected: i === index, disabled }}
          onPress={() => {
            if (i !== index) onChange(option.value);
          }}
          style={styles.segment}
        >
          <SegmentLabel
            label={option.label}
            position={i}
            progress={progress}
            activeColor={disabled ? theme.colors.textPrimary : theme.colors.onAction}
            inactiveColor={theme.colors.textPrimary}
          />
        </CustomPressable>
      ))}
    </View>
  );
}

function SegmentLabel({
  label,
  position,
  progress,
  activeColor,
  inactiveColor,
}: {
  label: string;
  position: number;
  progress: SharedValue<number>;
  activeColor: string;
  inactiveColor: string;
}) {
  const colorStyle = useAnimatedStyle(() => {
    const closeness = 1 - Math.min(Math.abs(progress.get() - position), 1);
    return { color: interpolateColor(closeness, [0, 1], [inactiveColor, activeColor]) };
  });
  return (
    <Animated.Text numberOfLines={1} style={[styles.label, colorStyle]}>
      {label}
    </Animated.Text>
  );
}

const styles = StyleSheet.create((theme) => ({
  track: {
    flexDirection: 'row',
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceControl,
    padding: TRACK_INSET,
  },
  thumb: {
    position: 'absolute',
    top: TRACK_INSET,
    bottom: TRACK_INSET,
    left: TRACK_INSET,
    borderRadius: theme.borderRadius.full,
  },
  segment: {
    flex: 1,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  label: {
    ...theme.typography.subtext1Bold,
  },
}));
