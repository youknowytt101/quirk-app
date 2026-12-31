/**
 * AI 页左右滑切换 提问 / 发帖（2026-12-22 用户要求），和点标题栏一样。
 *
 * - 内容（消息、标志和欢迎语、胶囊）跟着手指走、边走边淡；松手拖过 TURN_FRACTION 或甩得够快就换页：旧的继续滑走，新的从另一边滑进来。
 *   输入框、标题栏不动。标志 2026-12-23 用户要求也跟着页走，到新的一页重新出现
 * - 最左一页再右滑是侧边栏（HomeDrawerLayout），这里不接；最右一页不接左滑
 * - 触发距离和侧边栏一样大：案例问题、来源卡片、代码块、表格自己的横滑先认领
 * - 从输入框上起手的不算（拖光标、选字）；网页版只认触摸，鼠标拖动留给选文字
 */
import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { Gesture, PointerType } from 'react-native-gesture-handler';
import { cancelAnimation, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import type { AssistantSpace } from '@quirk/data/state/assistantStore';
import { MOTION_DURATION, MOTION_EASING, MOTION_SPRING } from '../../theme/motion';
import { TAB_SPACES } from './assistantSpaces';

const ACTIVATE_DX = 24;
const FAIL_DY = 14;
/** 拖过页宽的这么多就换 */
const TURN_FRACTION = 0.25;
/** 甩动超过这个速度（dp/s）不看距离，直接换 */
const FLING_VELOCITY = 500;
/** 旧的滑走 / 新的滑进来走多远 */
const SWAP_SHIFT = 80;

type Options = {
  space: AssistantSpace;
  width: number;
  /** 输入框顶边，从它往下起手的不算 */
  inputTop: number;
  onChange: (space: AssistantSpace) => void;
};

export function useSpaceSwipe({ space, width, inputTop, onChange }: Options) {
  const index = TAB_SPACES.findIndex((s) => s.key === space);
  const x = useSharedValue(0);
  const opacity = useSharedValue(1);

  /** 滑着换的页从哪边进来：1 = 右边，-1 = 左边；0 = 不是滑着换的 */
  const enterFrom = useRef(0);
  const turn = useCallback(
    (step: 1 | -1) => {
      const next = TAB_SPACES[index + step];
      if (!next) return;
      enterFrom.current = step;
      onChange(next.key);
    },
    [index, onChange],
  );
  useLayoutEffect(() => {
    const from = enterFrom.current;
    enterFrom.current = 0;
    cancelAnimation(x);
    cancelAnimation(opacity);
    x.set(from * SWAP_SHIFT);
    // 点标题栏、切模式换的：直接归位
    opacity.set(from === 0 ? 1 : 0);
    if (from === 0) return;
    x.set(withSpring(0, MOTION_SPRING.settle));
    opacity.set(withTiming(1, { duration: MOTION_DURATION.base }));
  }, [space, x, opacity]);

  const hasPrev = index > 0;
  const hasNext = index >= 0 && index < TAB_SPACES.length - 1;
  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(hasPrev || hasNext)
      .failOffsetY([-FAIL_DY, FAIL_DY])
      .onTouchesDown((e, manager) => {
        const touch = e.allTouches[0];
        if (e.numberOfTouches > 1 || touch == null || touch.y > inputTop || e.pointerType === PointerType.MOUSE) manager.fail();
      })
      .onUpdate((e) => {
        const dx = (e.translationX > 0 && !hasPrev) || (e.translationX < 0 && !hasNext) ? 0 : e.translationX;
        x.set(dx);
        opacity.set(interpolate(Math.abs(dx), [0, width], [1, 0], 'clamp'));
      })
      .onFinalize((e, success) => {
        const dx = x.get();
        if (dx === 0) return;
        const step = dx < 0 ? 1 : -1;
        /** 朝换页方向甩为正 */
        const speed = -step * e.velocityX;
        const go = success && speed > -FLING_VELOCITY && (Math.abs(dx) > width * TURN_FRACTION || speed > FLING_VELOCITY);
        if (!go) {
          x.set(withSpring(0, { ...MOTION_SPRING.settle, velocity: e.velocityX }));
          opacity.set(withTiming(1, { duration: MOTION_DURATION.fast }));
          return;
        }
        x.set(withTiming(dx - step * SWAP_SHIFT, { duration: MOTION_DURATION.fast, easing: MOTION_EASING.accelerate }));
        opacity.set(
          withTiming(0, { duration: MOTION_DURATION.fast }, (finished) => {
            if (finished) runOnJS(turn)(step);
          }),
        );
      });
    // 一边没有页的方向不认领，留给侧边栏
    if (hasPrev && hasNext) return pan.activeOffsetX([-ACTIVATE_DX, ACTIVATE_DX]);
    return pan.activeOffsetX(hasNext ? -ACTIVATE_DX : ACTIVATE_DX);
  }, [hasPrev, hasNext, inputTop, width, turn, x, opacity]);

  const contentStyle = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ translateX: x.get() }] }));
  return { gesture, contentStyle, isFirst: index <= 0 };
}
