/**
 * 拖动选数值的滑块（本版新增，2026-12-24 用户要求，DESIGN.md 3.7）。position 是 0 ～ 1 的共享值，换算成什么数由调用方定。
 * - 轨道 8 高，圆钮 28；整条 48 高都能按，点哪跳到哪，按住就跟手 1:1
 * - 拖动全在 UI 线程：手势直接写 position，圆钮和填充只动 transform，不经过 React（同日用户反馈卡顿后改）。
 *   onMove 是 worklet，每动一下在 UI 线程调；onRelease 松手时在 JS 调一次
 * - 横着动才接手，竖着动留给外面
 * - 读屏：adjustable，上下调一次走 onStep
 */
import { useMemo } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

const THUMB = 28;
const TRACK = 8;

type Props = {
  position: SharedValue<number>;
  /** worklet，引用要稳定（useCallback） */
  onMove: (position: number) => void;
  /** 引用要稳定（useCallback） */
  onRelease: () => void;
  /** 读屏上下调：1 加、-1 减 */
  onStep: (direction: 1 | -1) => void;
  disabled?: boolean;
  accessibilityLabel: string;
  /** 读屏念的当前值 */
  valueText: string;
  testID?: string;
};

export function Slider({ position, onMove, onRelease, onStep, disabled = false, accessibilityLabel, valueText, testID }: Props) {
  const { theme } = useUnistyles();
  const width = useSharedValue(0);
  const gesture = useMemo(() => {
    const moveTo = (x: number) => {
      'worklet';
      const range = width.get() - THUMB;
      if (range <= 0) return;
      const next = Math.min(1, Math.max(0, (x - THUMB / 2) / range));
      position.set(next);
      onMove(next);
    };
    const pan = Gesture.Pan()
      .enabled(!disabled)
      .shouldCancelWhenOutside(false)
      .activeOffsetX([-4, 4])
      .failOffsetY([-12, 12])
      .onStart((e) => moveTo(e.x))
      .onUpdate((e) => moveTo(e.x))
      // 甩得快时最后一段没有 update，松手再对一次
      .onEnd((e) => {
        moveTo(e.x);
        runOnJS(onRelease)();
      });
    const tap = Gesture.Tap()
      .enabled(!disabled)
      .onEnd((e, success) => {
        if (!success) return;
        moveTo(e.x);
        runOnJS(onRelease)();
      });
    return Gesture.Race(pan, tap);
  }, [disabled, width, position, onMove, onRelease]);
  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: position.get() * Math.max(0, width.get() - THUMB) }] }));
  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: position.get() * Math.max(0, width.get() - THUMB) + THUMB / 2 - width.get() }],
  }));
  const color = { backgroundColor: disabled ? theme.colors.textTertiary : theme.colors.actionPrimary };
  return (
    <GestureDetector gesture={gesture} touchAction="pan-y">
      <View
        testID={testID}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: valueText }}
        accessibilityState={{ disabled }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          if (!disabled) onStep(e.nativeEvent.actionName === 'increment' ? 1 : -1);
        }}
        onLayout={(e) => width.set(e.nativeEvent.layout.width)}
        style={styles.root}
      >
        <View style={styles.track}>
          <Animated.View style={[FILL, color, fillStyle]} />
        </View>
        <Animated.View style={[THUMB_STYLE, { boxShadow: theme.shadows.raised }, color, thumbStyle]} />
      </View>
    </GestureDetector>
  );
}

/** 动画组件的样式用普通对象 */
const FILL = { width: '100%', height: TRACK, borderRadius: TRACK / 2 } as const;
const THUMB_STYLE = { position: 'absolute', left: 0, width: THUMB, height: THUMB, borderRadius: THUMB / 2 } as const;

const styles = StyleSheet.create((theme) => ({
  root: { alignSelf: 'stretch', height: 48, justifyContent: 'center' },
  track: { height: TRACK, borderRadius: theme.borderRadius.full, overflow: 'hidden', backgroundColor: theme.colors.surfaceTrack },
}));
