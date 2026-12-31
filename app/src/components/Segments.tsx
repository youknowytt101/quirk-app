/**
 * 行内分段切换（宽度跟内容走；撑满一行的用 SegmentedControl）。2026-12-22 由 IconSegments 改来，
 * 首页侧边栏「首页样式」、AI 操作权限、AI 设置的接口类型共用，之前是三份各写各的。
 * - 胶囊底 switchElevated：半透明灰，放在页面底和 elevated 面板上都看得见（以前用 elevated，在侧边栏里和面板同色，底看不出来）
 * - 选中的那段是会滑动的实心滑块，时长 MOTION_DURATION.base，同 SegmentedControl、AI 页的分栏胶囊
 * - 点下去滑块先走，下一帧才调 onChange：换首页样式要重建整个信息流，同一帧里做的话要等它画完滑块才动，像没点到
 * - 每段给 Icon 就只画图标、文字留给读屏；不给就画文字
 */
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { MOTION_DURATION } from '../theme/motion';
import { CustomPressable } from './CustomPressable';

const ICON_SIZE = 16;

type Props<T extends string> = {
  value: T;
  options: readonly { value: T; label: string; Icon?: (props: { size: number; color: string }) => ReactNode }[];
  onChange: (value: T) => void;
  /** 每段的 testID = `${testIDPrefix}.${value}` */
  testIDPrefix?: string;
};

type Box = { x: number; width: number };

export function Segments<T extends string>({ value, options, onChange, testIDPrefix }: Props<T>) {
  const { theme } = useUnistyles();
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  /** 刚点的那段；onChange 跑完就清掉，回到以 value 为准（没改成就退回原位） */
  const [pending, setPending] = useState<T | null>(null);
  const shown = pending ?? value;
  const box = boxes[shown];
  const x = useSharedValue(0);
  const width = useSharedValue(0);

  useLayoutEffect(() => {
    if (!box) return;
    // 第一次量到宽度时直接到位，不从最左边滑过来
    if (width.get() === 0) {
      x.set(box.x);
      width.set(box.width);
      return;
    }
    x.set(withTiming(box.x, { duration: MOTION_DURATION.base }));
    width.set(withTiming(box.width, { duration: MOTION_DURATION.base }));
  }, [box, x, width]);

  const thumbStyle = useAnimatedStyle(() => ({ width: width.get(), transform: [{ translateX: x.get() }] }));

  return (
    // 外面这层让胶囊在竖排里靠左、在横排里跟着行居中，宽度都跟内容走
    <View style={styles.root}>
      <View style={styles.track} accessibilityRole="radiogroup">
        <Animated.View pointerEvents="none" style={[styles.thumb, thumbStyle]} />
        {options.map((o) => {
          const selected = o.value === shown;
          return (
            <View
              key={o.value}
              onLayout={(e) => {
                const { x: left, width: w } = e.nativeEvent.layout;
                setBoxes((prev) => (prev[o.value]?.x === left && prev[o.value]?.width === w ? prev : { ...prev, [o.value]: { x: left, width: w } }));
              }}
            >
              <CustomPressable
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={o.label}
                testID={testIDPrefix ? `${testIDPrefix}.${o.value}` : undefined}
                hitSlop={{ top: 8, bottom: 8 }}
                style={styles.segment}
                onPress={() => {
                  if (selected) return;
                  setPending(o.value);
                  requestAnimationFrame(() => {
                    onChange(o.value);
                    setPending(null);
                  });
                }}
              >
                {o.Icon ? (
                  <o.Icon size={ICON_SIZE} color={selected ? theme.colors.onAction : theme.colors.textSecondary} />
                ) : (
                  <Text style={[styles.label, selected ? styles.labelSelected : null]}>{o.label}</Text>
                )}
              </CustomPressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const TRACK_PADDING = 2;

const styles = StyleSheet.create((theme) => ({
  root: { flexDirection: 'row' },
  track: {
    flexDirection: 'row',
    padding: TRACK_PADDING,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceControl,
  },
  thumb: {
    position: 'absolute',
    left: 0,
    top: TRACK_PADDING,
    bottom: TRACK_PADDING,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.actionPrimary,
  },
  segment: { height: 32, paddingHorizontal: theme.spacing.sm, alignItems: 'center', justifyContent: 'center' },
  label: { ...theme.typography.subtext1Medium, color: theme.colors.textSecondary },
  labelSelected: { color: theme.colors.onAction },
}));
