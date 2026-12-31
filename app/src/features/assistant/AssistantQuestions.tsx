/**
 * 提问页输入框上面的一排案例问题（2026-12-22 用户要求）：一次五个胶囊，点了填进输入框（不直接发，可以改）。
 * 换一批：在这一排的开头往右划（手指右滑），拉过 PULL 松手换下一批；往左划到底继续拉也换。
 * 最左边一直有个虚线圆泡（刷新图标，2026-12-22 用户要求，不然看不出能右滑换）：往右拉时图标跟着转，点它也换。
 * 题库是文案 assistant.questions（每种语言一份），每次进来打乱，轮完再从头。
 *
 * 不用 ScrollView：安卓的横向列表划到头就不动了，接不到「继续拉」。这里自己用一个 Pan 管平移、惯性和两头的回弹；
 * 横向 10 就认领，早于侧边栏的 24（HomeDrawerLayout PAN_ACTIVATE_DX），在这一排上右滑不会带出侧边栏。
 */
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withDecay, withTiming } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from '../../components/CustomPressable';
import { RotateCcwIcon } from '../../components/icons';
import { MOTION_DURATION } from '../../theme/motion';

const BATCH = 5;
/** 过头以后的阻力 */
const RESIST = 0.5;
/** 过头多少（阻力后的 dp）松手就换一批 */
const PULL = 44;
/** 旧的一批滑出 / 新的一批滑入走多远、多久 */
const SWAP_SHIFT = 80;
const SWAP_MS = MOTION_DURATION.fast;
const REFRESH_ICON_SIZE = 20;
/** 给内层一个放得下全部胶囊的宽度：不然整排被父级宽度截住，量不到真实宽 */
const MEASURE_WIDTH = 4000;

function shuffle(count: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

export function AssistantQuestions({ onPick }: { onPick: (question: string) => void }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const questions = t('assistant.questions', { returnObjects: true }) as unknown as string[];
  const [order] = useState(() => shuffle(questions.length));
  const [batch, setBatch] = useState(0);
  const shown = Array.from({ length: BATCH }, (_, i) => questions[order[(batch * BATCH + i) % order.length]!]!);

  const x = useSharedValue(0);
  const opacity = useSharedValue(1);
  const from = useSharedValue(0);
  const rowWidth = useSharedValue(0);
  const viewWidth = useSharedValue(0);
  /** 正在换批：不接新的手势 */
  const swapping = useSharedValue(false);

  /** dir 1 = 往右换（新的从左边进来），-1 相反 */
  const next = useCallback(
    (dir: 1 | -1) => {
      setBatch((b) => b + 1);
      x.set(-dir * SWAP_SHIFT);
      x.set(withTiming(0, { duration: SWAP_MS * 2 }));
      opacity.set(withTiming(1, { duration: SWAP_MS * 2 }));
      swapping.set(false);
    },
    [x, opacity, swapping],
  );

  /** 滑出旧的一批再换；手势松手和点虚线泡共用 */
  const swap = useCallback(
    (dir: 1 | -1) => {
      'worklet';
      if (swapping.get()) return;
      swapping.set(true);
      x.set(withTiming(x.get() + dir * SWAP_SHIFT, { duration: SWAP_MS }));
      opacity.set(
        withTiming(0, { duration: SWAP_MS }, () => {
          runOnJS(next)(dir);
        }),
      );
    },
    [x, opacity, swapping, next],
  );

  const pan = useMemo(() => {
    const min = () => {
      'worklet';
      return Math.min(0, viewWidth.get() - rowWidth.get());
    };
    return Gesture.Pan()
      .activeOffsetX([-10, 10])
      .failOffsetY([-14, 14])
      .onStart(() => {
        cancelAnimation(x);
        from.set(x.get());
      })
      .onUpdate((e) => {
        if (swapping.get()) return;
        const raw = from.get() + e.translationX;
        const low = min();
        x.set(raw > 0 ? raw * RESIST : raw < low ? low + (raw - low) * RESIST : raw);
      })
      .onEnd((e) => {
        if (swapping.get()) return;
        const low = min();
        const at = x.get();
        const dir = at > PULL ? 1 : at < low - PULL ? -1 : 0;
        if (dir !== 0) swap(dir);
        else if (at > 0 || at < low) x.set(withTiming(at > 0 ? 0 : low, { duration: SWAP_MS * 2 }));
        else x.set(withDecay({ velocity: e.velocityX, clamp: [low, 0] }));
      });
  }, [x, from, rowWidth, viewWidth, swapping, swap]);

  const rowStyle = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ translateX: x.get() }] }));
  const refreshStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${interpolate(x.get(), [0, PULL], [0, -180], 'clamp')}deg` }] }));

  return (
    <GestureDetector gesture={pan} touchAction="pan-y">
      <View style={styles.view} onLayout={(e) => viewWidth.set(e.nativeEvent.layout.width)}>
        <Animated.View style={[styles.measure, rowStyle]}>
          <View style={styles.row} onLayout={(e) => rowWidth.set(e.nativeEvent.layout.width)}>
            <CustomPressable
              accessibilityRole="button"
              accessibilityLabel={t('assistant.moreQuestions')}
              testID="assistant.moreQuestions"
              onPress={() => swap(1)}
              style={styles.refresh}
            >
              <Animated.View style={refreshStyle}>
                <RotateCcwIcon size={REFRESH_ICON_SIZE} color={theme.colors.textSecondary} />
              </Animated.View>
            </CustomPressable>
            {shown.map((q) => (
              <CustomPressable key={q} accessibilityRole="button" onPress={() => onPick(q)} style={styles.capsule}>
                <Text style={styles.label} numberOfLines={1}>
                  {q}
                </Text>
              </CustomPressable>
            ))}
          </View>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create((theme) => ({
  view: { overflow: 'hidden', paddingBottom: theme.spacing.sm },
  measure: { width: MEASURE_WIDTH, flexDirection: 'row' },
  row: { flexDirection: 'row', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md },
  refresh: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: theme.colors.textTertiary,
  },
  capsule: {
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceCard,
  },
  label: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
}));
