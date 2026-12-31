/**
 * For You 首格的 "Hold to save" 长按引导，对应m3209 HoldToSaveCoachmark
 * （挂载点：m3208 renderHoldToSaveItemWrapper → m3455 ForYouFeedContent 的 MasonryGrid renderItemWrapper）。
 *
 * 参考版结构（m3209，样式见 work/data/stylesheets.json "3209"）：
 *   View[container(flex 1, position relative) + index===0 && containerFirst(背景色 colors.surfacePage)]
 *     onLayout（只有 index===0 才挂）量容器高度
 *     Animated.View[content(flex 1, position relative) + tile 动画样式]
 *       children（格子本体）
 *       显示时：Animated.View[overlay(scrimBottomInset) + overlay 透明度]  pointerEvents="none"
 *         View[pointerGroup: alignItems center, gap 10, maxWidth '84%']
 *           GesturePointer progress size={28}
 *           容器高 − scrimBottomInset >= 110 时才有 Text[label]（typography.bodyMedium，白字居中，numberOfLines 2）
 *   overlay(bottomInset) = {...StyleSheet.absoluteFillObject, bottom: bottomInset,
 *     alignItems/justifyContent center, borderRadius: borderRadius.element, backgroundColor 'rgba(0, 0, 0, 0.5)'}
 *
 * 显示条件（m2716 shouldShowHoldToSaveCoachmark）：
 *   enabled(config.coachmarksEnabled，m1394 里固定 true) && focused && index === 0 && !completed && !screenReaderEnabled
 *
 * 动画参数（m3209 模块常量 L68-L79，逐字）：
 *   POINTER_SIZE 28、PRESS_DURATION 380、RELEASE_DURATION 450、CYCLE_INTERVAL 2180、
 *   TILE_DELAY 150、MAX_CYCLES 10、OVERLAY_FADE_DURATION 175
 * 时序（m3209 runCycle）：
 *   t=0    pointerProgress → withTiming(1, 380, Easing.inOut(Easing.ease))
 *   t=150  tilePhase       → withTiming(1, 380, Easing.inOut(Easing.ease))
 *   t=730  pointerProgress → withTiming(0, 450, Easing.out(Easing.cubic))
 *   t=880  tilePhase       → withTiming(0, 450, Easing.out(Easing.cubic))
 *   每轮结束 cycles += 1，cycles < 10 时 setTimeout(runCycle, 2180)
 *   出现时 overlayOpacity → withTiming(1, 175)；不显示 / 卸载时 cancelAnimation 并全部归 0。
 * tile 动画（worklet 原文 work/data/worklets/library/HoldToSaveCoachmark.tsx__m3209.js）：
 *   opacity = interpolate(tilePhase, [0,1], [1,0.9])，scale = interpolate(tilePhase, [0,1], [1,0.96])；
 *   reducedMotion 时 opacity/scale 恒为 1，且不跑循环。
 */
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Text, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { GesturePointer } from '../../components/GesturePointer';
import { useCoachmarkCompleted } from '../../state/coachmarks';
import { MOTION_DURATION, MOTION_EASING } from '../../theme/motion';

/** m3209 L68-L79 */
const POINTER_SIZE = 28;
const PRESS_DURATION = 380;
const RELEASE_DURATION = 450;
const CYCLE_INTERVAL = 2180;
const TILE_DELAY = 150;
const MAX_CYCLES = 10;
/** m3209 L95：overlayOpacity 的 withTiming 时长 */
const OVERLAY_FADE_DURATION = MOTION_DURATION.base;
/** m3209 L793：容器高 − scrimBottomInset 小于这个值就不画文字 */
const LABEL_MIN_HEIGHT = 110;

type Props = {
  /** 格子在瀑布流里的序号，只有 0 会显示 */
  index: number;
  /** 格子底部页脚高度（m2460 getItemFooterHeight）；本版格子没有页脚，恒为 0 */
  scrimBottomInset?: number;
  children: React.ReactNode;
};

export function HoldToSaveCoachmark({ index, scrimBottomInset = 0, children }: Props) {
  const { t } = useTranslation();
  const completed = useCoachmarkCompleted('holdToSave');
  const reducedMotion = useReducedMotion();
  const focused = useIsFocused();

  // m2705 useScreenReaderEnabled
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((value) => {
        if (active) setScreenReaderEnabled(value);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReaderEnabled);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  // m2716 shouldShowHoldToSaveCoachmark；enabled = config.coachmarksEnabled（m1394 固定 true）
  const visible = focused && index === 0 && !completed && !screenReaderEnabled;

  const [containerHeight, setContainerHeight] = useState(0);

  const pointerProgress = useSharedValue(0);
  const tilePhase = useSharedValue(0);
  const overlayOpacity = useSharedValue(0);

  useEffect(() => {
    if (!visible) {
      cancelAnimation(pointerProgress);
      cancelAnimation(tilePhase);
      overlayOpacity.set(0);
      pointerProgress.set(0);
      tilePhase.set(0);
      return;
    }

    overlayOpacity.set(withTiming(1, { duration: OVERLAY_FADE_DURATION }));

    if (reducedMotion) {
      pointerProgress.set(0);
      tilePhase.set(0);
      return;
    }

    const timeouts = new Set<ReturnType<typeof setTimeout>>();
    let cycles = 0;

    const runCycle = () => {
      timeouts.clear();
      pointerProgress.set(withTiming(1, { duration: PRESS_DURATION, easing: MOTION_EASING.standard }));
      timeouts.add(
        setTimeout(() => {
          tilePhase.set(withTiming(1, { duration: PRESS_DURATION, easing: MOTION_EASING.standard }));
        }, TILE_DELAY),
      );
      timeouts.add(
        setTimeout(() => {
          pointerProgress.set(withTiming(0, { duration: RELEASE_DURATION, easing: MOTION_EASING.decelerate }));
        }, 730),
      );
      timeouts.add(
        setTimeout(() => {
          tilePhase.set(withTiming(0, { duration: RELEASE_DURATION, easing: MOTION_EASING.decelerate }));
        }, 880),
      );
      cycles += 1;
      if (cycles < MAX_CYCLES) {
        timeouts.add(setTimeout(runCycle, CYCLE_INTERVAL));
      }
    };

    runCycle();

    return () => {
      timeouts.forEach(clearTimeout);
      cancelAnimation(pointerProgress);
      cancelAnimation(tilePhase);
    };
  }, [visible, reducedMotion, pointerProgress, tilePhase, overlayOpacity]);

  // 原 HoldToSaveCoachmarkTsx1
  const tileStyle = useAnimatedStyle(() => ({
    opacity: reducedMotion ? 1 : interpolateTile(tilePhase.get(), 1, 0.9),
    transform: [{ scale: reducedMotion ? 1 : interpolateTile(tilePhase.get(), 1, 0.96) }],
  }));
  // 原 HoldToSaveCoachmarkTsx2
  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlayOpacity.get() }));

  const isFirst = index === 0;

  return (
    <View
      style={[styles.container, isFirst && styles.containerFirst]}
      onLayout={isFirst ? (event) => setContainerHeight(event.nativeEvent.layout.height) : undefined}
    >
      <Animated.View style={[styles.content, tileStyle]}>
        {children}
        {visible ? (
          <Animated.View pointerEvents="none" style={[styles.overlay(scrimBottomInset), overlayStyle]}>
            <View style={styles.pointerGroup}>
              <GesturePointer progress={pointerProgress} size={POINTER_SIZE} />
              {containerHeight - scrimBottomInset >= LABEL_MIN_HEIGHT ? (
                <Text style={styles.label} allowFontScaling={false} numberOfLines={2}>
                  {t('coachmarks.holdToSave')}
                </Text>
              ) : null}
            </View>
          </Animated.View>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** interpolate(value, [0, 1], [from, to])，只有两个端点，直接线性算，避免 worklet 里引 interpolate */
function interpolateTile(value: number, from: number, to: number) {
  'worklet';
  const clamped = Math.min(1, Math.max(0, value));
  return from + (to - from) * clamped;
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, position: 'relative' },
  containerFirst: { backgroundColor: theme.colors.surfacePage },
  content: { flex: 1, position: 'relative' },
  // 参考版是 {...StyleSheet.absoluteFillObject, bottom: bottomInset, ...}，这里把 absoluteFillObject 展开写
  overlay: (bottomInset: number) => ({
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: bottomInset,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderRadius: theme.borderRadius.element,
    backgroundColor: theme.colors.mediaScrim,
  }),
  pointerGroup: { alignItems: 'center', gap: theme.spacing.xs, maxWidth: '84%' },
  label: {
    ...theme.typography.bodyMedium,
    color: theme.colors.onMedia,
    textAlign: 'center',
  },
}));
