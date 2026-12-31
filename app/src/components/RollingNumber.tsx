/**
 * 会滚动的整数（本版新增，2026-12-24 用户要求，转 Coin 的数量用）：每一位是一条竖着的 0 ～ 9，变了就滚过去，像里程表。
 * - 数变大往上滚、变小往下滚；9 → 0 接着往前转，不倒着扫一遍；连续变时从当前位置接着滚
 * - 滚的时候模糊、停稳清楚；位数变了，新的一位淡入，其余的平移让位
 *
 * 不卡、没有方框（同日用户反馈后重写，做法参考 NumberFlow 的上下渐隐和 Reanimated 的性能指南）：
 * - value 是共享值，滚动全在 UI 线程算，拖的时候这里一次都不重渲染；每一位只挂两段多行文字，不是十几个
 * - 模糊不用 filter：那个每帧重算，而且按每一位的方框裁，糊出来是一块块矩形。这里预先放一份糊好的数字
 *   （文字阴影），和清楚的那份按滚动距离交叉淡化。安卓 12 以下也有效果
 * - 裁剪只有整行一个窗口，左右不裁；上下用底色渐隐盖住，所以要传 background（放在实底上用）
 * 字号固定不跟系统放大（每格高度要对得上）。读屏由外面念。
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { MOTION_DURATION, MOTION_EASING } from '../theme/motion';

/** 末尾再放一个 0：从 9 往前转到 0 时接得上 */
const STRIP = '0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n0';
const LINES = 11;
/** 窗口上下各多出这么多；渐隐从窗口边盖到格子里同样远，正好到字的上下沿，停稳时看不到隔壁的数 */
const FADE = 6;
/** 文字两边留的空，模糊溢出来不会被文字自己的边界切掉 */
const PAD = 14;
const BLUR_RADIUS = 14;
/** 离目标多少格就全糊 */
const FULL_BLUR_AT = 0.7;
const TIMING = { duration: MOTION_DURATION.base, easing: MOTION_EASING.decelerate };

const lengthOf = (n: number) => {
  'worklet';
  return String(Math.max(0, Math.trunc(n))).length;
};
const mod10 = (n: number) => {
  'worklet';
  return ((n % 10) + 10) % 10;
};

type Props = {
  value: SharedValue<number>;
  /** 最多显示几位 */
  maxDigits: number;
  /** 一格大约多高（行高）；实际按量到的来，免得小数像素累积错位 */
  lineHeight: number;
  /** 字号、字重；颜色单独传 */
  textStyle: StyleProp<TextStyle>;
  /** #RRGGBB */
  color: string;
  /** 底色，#RRGGBB */
  background: string;
  /** 跟在数字右边的东西，位数变了一起平移 */
  trailing?: ReactNode;
};

type Metrics = { width: number; cell: number };

export function RollingNumber({ value, maxDigits, lineHeight, textStyle, color, background, trailing }: Props) {
  const [metrics, setMetrics] = useState<Metrics>({ width: lineHeight * 0.55, cell: lineHeight });
  const [initialLength] = useState(() => lengthOf(value.get()));
  const length = useSharedValue(initialLength);
  useAnimatedReaction(
    () => lengthOf(value.get()),
    (n, before) => {
      if (before == null) length.set(n);
      else if (n !== before) length.set(withTiming(n, TIMING));
    },
  );
  const { width, cell } = metrics;
  const trailingStyle = useAnimatedStyle(() => ({ transform: [{ translateX: (length.get() * width) / 2 }] }));
  const clear = `${background}00`;
  return (
    <View style={{ alignSelf: 'stretch', height: cell }} pointerEvents="box-none">
      {/* 量一段数字：宽和每格高 */}
      <Text
        allowFontScaling={false}
        aria-hidden
        onLayout={(e) => {
          const next = { width: e.nativeEvent.layout.width, cell: e.nativeEvent.layout.height / LINES };
          if (next.width > 0 && (Math.abs(next.width - width) > 0.05 || Math.abs(next.cell - cell) > 0.05)) setMetrics(next);
        }}
        style={[textStyle, MEASURE, { lineHeight }]}
      >
        {STRIP}
      </Text>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={[WINDOW, { height: cell + FADE * 2 }]}
      >
        {Array.from({ length: maxDigits }, (_, place) => (
          // 按位（个十百）认，不按从左数第几个
          <Slot key={place} place={place} value={value} length={length} metrics={metrics} lineHeight={lineHeight} textStyle={textStyle} color={color} />
        ))}
        <LinearGradient colors={[background, clear]} style={[EDGE, { top: 0 }]} />
        <LinearGradient colors={[clear, background]} style={[EDGE, { bottom: 0 }]} />
      </View>
      {trailing ? <Animated.View style={[TRAILING, trailingStyle]}>{trailing}</Animated.View> : null}
    </View>
  );
}

type SlotProps = Pick<Props, 'value' | 'lineHeight' | 'textStyle' | 'color'> & { place: number; length: SharedValue<number>; metrics: Metrics };

function Slot({ place, value, length, metrics, lineHeight, textStyle, color }: SlotProps) {
  const { width, cell } = metrics;
  const unit = 10 ** place;
  const [initial] = useState(() => Math.floor(value.get() / unit) % 10);
  /** 一直累加的位置，除以 10 的余数是现在显示的数；goal 是要停在哪 */
  const position = useSharedValue(initial);
  const goal = useSharedValue(initial);
  useAnimatedReaction(
    () => value.get(),
    (now, before) => {
      const digit = Math.floor(now / unit) % 10;
      if (before == null) {
        // 挂载和第一次跑之间数可能已经变了（余额刚取到、多出一位），直接对上
        goal.set(digit);
        position.set(digit);
        return;
      }
      const forward = mod10(digit - mod10(goal.get()));
      if (forward === 0) return;
      const next = goal.get() + (now > before ? forward : forward - 10);
      goal.set(next);
      position.set(withTiming(next, TIMING));
    },
  );
  const slot = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, length.get() - place)),
    transform: [{ translateX: (length.get() / 2 - place - 1) * width - PAD }],
  }));
  const sharp = useAnimatedStyle(() => {
    const blur = Math.min(1, Math.abs(goal.get() - position.get()) / FULL_BLUR_AT);
    return { opacity: 1 - blur, transform: [{ translateY: -mod10(position.get()) * cell }] };
  });
  const blurred = useAnimatedStyle(() => {
    const blur = Math.min(1, Math.abs(goal.get() - position.get()) / FULL_BLUR_AT);
    return { opacity: blur, transform: [{ translateY: -mod10(position.get()) * cell }] };
  });
  const text = [textStyle, { lineHeight, width: width + PAD * 2 }, STRIP_STYLE];
  return (
    <Animated.View style={[SLOT, slot]}>
      <Animated.View style={sharp}>
        <Text allowFontScaling={false} style={[text, { color }]}>
          {STRIP}
        </Text>
      </Animated.View>
      <Animated.View style={[SLOT_BLUR, blurred]}>
        {/* 字本身几乎透明，只看得见阴影。阴影颜色不能完全不透明：安卓那样会改用字的透明度，就什么都没有了 */}
        <Text
          allowFontScaling={false}
          style={[text, { color: `${color}01`, textShadowColor: `${color}FE`, textShadowRadius: BLUR_RADIUS, textShadowOffset: { width: 0, height: 0 } }]}
        >
          {STRIP}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

/** 动画组件的样式用普通对象 */
const MEASURE = { position: 'absolute', opacity: 0, includeFontPadding: false } as const;
const WINDOW = { position: 'absolute', top: -FADE, left: 0, right: 0, overflow: 'hidden' } as const;
const EDGE = { position: 'absolute', left: 0, right: 0, height: FADE * 2 } as const;
const SLOT = { position: 'absolute', top: FADE, left: '50%' } as const;
const SLOT_BLUR = { position: 'absolute', top: 0, left: 0 } as const;
const STRIP_STYLE = { textAlign: 'center', includeFontPadding: false } as const;
const TRAILING = { position: 'absolute', top: 0, bottom: 0, left: '50%', justifyContent: 'center' } as const;
