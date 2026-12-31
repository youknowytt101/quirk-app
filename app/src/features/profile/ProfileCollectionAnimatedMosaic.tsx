/**
 * 主页合集空态的动态马赛克（m3057 ProfileCollectionAnimatedMosaic，图片 m3058 ~ m3075 assets/profile/packs）。
 *
 * 参考版：
 * - 外框 mosaic { 72 × 72, overflow hidden, radius 20, background }；里面左右两列 mosaicColumn(side)
 *   { absolute, 宽 35, gap 2, left 0 / 37；左列 top 0、右列 bottom 0 }
 * - 6 组（pack-1 ~ pack-6），每组左右各 1 或 2 张（pack 1/3/5 左 1 右 2，pack 2/4/6 左 2 右 1）；
 *   一组 = mosaicGroup { 宽 100%, 高 72, gap 2 }，里面每张 mosaicImage { flex 1, 宽 100%, elevated }，expo-image cover、transition 150
 * - 左列组序 = [...6 组, 第 1 组]（末尾补一份做无缝循环）；右列反过来排、贴底，往下走
 * - 动画：聚焦且没开减弱动态时，1000ms 后起步；每步 progress 弹到下一格（withSpring { duration 850, dampingRatio 0.85 }），
 *   到最后一格（补的那份）弹完瞬间归 0，步号归 0；之后每 1850ms 一步。左列 translateY = −progress × 74（MOSAIC_ROW_STEP），右列 +progress × 74
 * - 右列组序与贴底方向按动画推断（待确认）
 */
import { useIsFocused } from '@react-navigation/native';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { borderRadius } from '@quirk/tokens/tokens';
import { MOTION_DURATION } from '../../theme/motion';

/* eslint-disable @typescript-eslint/no-require-imports */
const PACK_IMAGES: Record<string, number> = {
  'pack-1-1': require('../../../assets/images/profile/packs/pack-1-1.png'),
  'pack-1-2': require('../../../assets/images/profile/packs/pack-1-2.png'),
  'pack-1-3': require('../../../assets/images/profile/packs/pack-1-3.png'),
  'pack-2-1': require('../../../assets/images/profile/packs/pack-2-1.png'),
  'pack-2-2': require('../../../assets/images/profile/packs/pack-2-2.png'),
  'pack-2-3': require('../../../assets/images/profile/packs/pack-2-3.png'),
  'pack-3-1': require('../../../assets/images/profile/packs/pack-3-1.png'),
  'pack-3-2': require('../../../assets/images/profile/packs/pack-3-2.png'),
  'pack-3-3': require('../../../assets/images/profile/packs/pack-3-3.png'),
  'pack-4-1': require('../../../assets/images/profile/packs/pack-4-1.png'),
  'pack-4-2': require('../../../assets/images/profile/packs/pack-4-2.png'),
  'pack-4-3': require('../../../assets/images/profile/packs/pack-4-3.png'),
  'pack-5-1': require('../../../assets/images/profile/packs/pack-5-1.png'),
  'pack-5-2': require('../../../assets/images/profile/packs/pack-5-2.png'),
  'pack-5-3': require('../../../assets/images/profile/packs/pack-5-3.png'),
  'pack-6-1': require('../../../assets/images/profile/packs/pack-6-1.png'),
  'pack-6-2': require('../../../assets/images/profile/packs/pack-6-2.png'),
  'pack-6-3': require('../../../assets/images/profile/packs/pack-6-3.png'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

type Pack = { id: string; left: string[]; right: string[] };
const PACKS: Pack[] = [
  { id: 'pack-1', left: ['pack-1-1'], right: ['pack-1-2', 'pack-1-3'] },
  { id: 'pack-2', left: ['pack-2-1', 'pack-2-2'], right: ['pack-2-3'] },
  { id: 'pack-3', left: ['pack-3-1'], right: ['pack-3-2', 'pack-3-3'] },
  { id: 'pack-4', left: ['pack-4-1', 'pack-4-2'], right: ['pack-4-3'] },
  { id: 'pack-5', left: ['pack-5-1'], right: ['pack-5-2', 'pack-5-3'] },
  { id: 'pack-6', left: ['pack-6-1', 'pack-6-2'], right: ['pack-6-3'] },
];
const LEFT_GROUPS: Pack[] = [...PACKS, { ...PACKS[0], id: `${PACKS[0].id}-loop` }];
const RIGHT_GROUPS: Pack[] = [...LEFT_GROUPS].reverse();

/** m3057 模块常量 */
const MOSAIC_SIZE = 72;
const MOSAIC_GAP = 2;
const MOSAIC_RADIUS = borderRadius.lg;
const COLUMN_WIDTH = 35;
const RIGHT_COLUMN_LEFT = 37;
const FIRST_STEP_DELAY = 1000;
const STEP_INTERVAL = 1850;
const MOSAIC_ROW_STEP = 74;
const STEP_SPRING = { duration: 850, dampingRatio: 0.85 };

export function ProfileCollectionAnimatedMosaic({ style }: { style?: StyleProp<ViewStyle> }) {
  const isFocused = useIsFocused();
  const reducedMotion = useReducedMotion();
  const shouldAnimate = isFocused && !reducedMotion;
  const progress = useSharedValue(0);

  // 原 t1 / animateNextStep
  useEffect(() => {
    cancelAnimation(progress);
    progress.set(0);
    if (!shouldAnimate) return;
    let step = 0;
    let timer: ReturnType<typeof setTimeout>;
    const animateNextStep = () => {
      step += 1;
      const isLoopFrame = step === LEFT_GROUPS.length - 1;
      // 原 Tsx1：弹完且是补的那一格 → 归 0
      progress.set(
        withSpring(step, STEP_SPRING, (finished) => {
          'worklet';
          if (finished && isLoopFrame) progress.set(0);
        }),
      );
      if (isLoopFrame) step = 0;
      timer = setTimeout(animateNextStep, STEP_INTERVAL);
    };
    timer = setTimeout(animateNextStep, FIRST_STEP_DELAY);
    return () => {
      clearTimeout(timer);
      cancelAnimation(progress);
    };
  }, [shouldAnimate, progress]);

  // 原 Tsx2 / Tsx3
  const leftStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -progress.get() * MOSAIC_ROW_STEP }] }));
  const rightStyle = useAnimatedStyle(() => ({ transform: [{ translateY: progress.get() * MOSAIC_ROW_STEP }] }));

  return (
    <View style={[styles.mosaic, style]}>
      <MosaicColumn groups={LEFT_GROUPS} side="left" style={leftStyle} />
      <MosaicColumn groups={RIGHT_GROUPS} side="right" style={rightStyle} />
    </View>
  );
}

/** 原 MosaicColumn */
function MosaicColumn({ groups, side, style }: { groups: Pack[]; side: 'left' | 'right'; style: ReturnType<typeof useAnimatedStyle> }) {
  return (
    <Animated.View style={[styles.mosaicColumn(side), style]}>
      {groups.map((g) => (
        <MosaicGroupStack key={`${side}-${g.id}`} imageNames={side === 'left' ? g.left : g.right} />
      ))}
    </Animated.View>
  );
}

/** 原 MosaicGroupStack */
function MosaicGroupStack({ imageNames }: { imageNames: string[] }) {
  return (
    <View style={styles.mosaicGroup}>
      {imageNames.map((name) => (
        <Image key={name} source={PACK_IMAGES[name]} style={styles.mosaicImage} contentFit="cover" transition={MOTION_DURATION.base} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  mosaic: {
    width: MOSAIC_SIZE,
    height: MOSAIC_SIZE,
    overflow: 'hidden',
    borderRadius: MOSAIC_RADIUS,
    backgroundColor: theme.colors.surfacePage,
  },
  mosaicColumn: (side: 'left' | 'right') => ({
    position: 'absolute',
    top: side === 'left' ? 0 : undefined,
    bottom: side === 'right' ? 0 : undefined,
    left: side === 'left' ? 0 : RIGHT_COLUMN_LEFT,
    width: COLUMN_WIDTH,
    gap: MOSAIC_GAP,
  }),
  mosaicGroup: {
    width: '100%',
    height: MOSAIC_SIZE,
    gap: MOSAIC_GAP,
  },
  mosaicImage: {
    flex: 1,
    width: '100%',
    backgroundColor: theme.colors.surfaceCard,
  },
}));
