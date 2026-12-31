/**
 * 图片页的手势（2026-12-24 用户定）：
 * - 点一下：收起 / 显示界面（onTap）
 * - 双击：放大到铺满屏幕（长图铺满宽），再双击还原；双指缩放后停在那里
 * - 放大后单指拖着看，不翻页、不返回
 * - 没放大时上下滑：图片跟着手指走、背景变淡，松手时拖得够远或够快就返回，不够就弹回原位
 * - 左右滑：先在这条帖子的几张图之间翻；第一张往右、最后一张往左（单张两边都是）同上下滑，返回
 * - 长按：onLongPress
 * - locked（评论 /「谁收藏了」面板开着）：只认点一下
 * 页面没有别的滚动，网页版 touchAction 设 none，浏览器不插手，和原生走同一套。
 *
 * x 是相对锚点页的位移（0 = 点开的那张在视口里）：先只有一张、组里其他几张晚到时，点开的那张位置不变。
 */
import { Gesture } from 'react-native-gesture-handler';
import { cancelAnimation, runOnJS, useAnimatedReaction, useDerivedValue, useSharedValue, withDecay, withSpring, withTiming } from 'react-native-reanimated';

import { MOTION_DURATION, MOTION_EASING, MOTION_SPRING } from '../../../theme/motion';

export const MEDIA_LONG_PRESS_MS = 500;
const TAP_MAX_MS = 250;
const TAP_MAX_DISTANCE = 10;
/** 两下之间最多隔这么久算双击；单击要等这么久才生效 */
const DOUBLE_TAP_DELAY_MS = 250;
const DOUBLE_TAP_MAX_DISTANCE = 20;
/** 手指走出这么多才算滑 */
const PAN_MIN_DISTANCE = 8;
/** 激活后再走这么多才分得清横竖 */
const DECIDE_DISTANCE = 2;
/** 拖出这么远、或松手时这么快（dp/秒），就返回 */
const DISMISS_DISTANCE = 90;
const DISMISS_VELOCITY = 700;
/** 松手后顺着手指方向再飞出去多少 */
const DISMISS_FLING = 120;
/** 横滑走过页宽的这么多、或松手时这么快，翻一张 */
const PAGE_DISTANCE_RATIO = 0.3;
const PAGE_VELOCITY = 400;
/** 拖到屏幕高的这么多时背景全透明 */
const FADE_DISTANCE_RATIO = 0.6;
/** 超过这个倍数算放大中 */
const ZOOMED = 1.01;
const MAX_SCALE = 6;
/** 图和屏幕比例接近时，双击放到这么大 */
const DOUBLE_TAP_SCALE = 2.5;
/** 铺满屏幕要放大超过这么多，双击就直接铺满 */
const DOUBLE_TAP_FILL_MIN = 1.5;
/** 双指捏小时最多缩到这么小，松手回弹 */
const PINCH_MIN_SCALE = 0.6;
/** 拖过图片边缘时只跟这么多 */
const EDGE_RESISTANCE = 0.35;

/** 一张图按原比例放进屏幕后的大小；视频、模糊着的不能放大 */
export type PhotoFrameSize = { width: number; height: number; zoomable: boolean };

type Args = {
  width: number;
  height: number;
  frames: PhotoFrameSize[];
  /** 点开的是第几张 */
  anchor: number;
  locked: boolean;
  onPageChange: (page: number) => void;
  onDismiss: () => void;
  onTap: () => void;
  onLongPress: () => void;
  onZoomChange: (zoomed: boolean) => void;
};

/** 放大后这一边能往两侧各挪多远 */
function panLimit(content: number, viewport: number) {
  'worklet';
  return Math.max(0, (content - viewport) / 2);
}

function clamp(value: number, limit: number) {
  'worklet';
  return Math.min(limit, Math.max(-limit, value));
}

function resist(value: number, limit: number) {
  'worklet';
  const inside = clamp(value, limit);
  return inside + (value - inside) * EDGE_RESISTANCE;
}

export function usePhotoGestures({ width, height, frames, anchor, locked, onPageChange, onDismiss, onTap, onLongPress, onZoomChange }: Args) {
  const last = frames.length - 1;
  const minX = -(last - anchor) * width;
  const maxX = anchor * width;
  const x = useSharedValue(0);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  /** 1 = 正在退出 */
  const leaving = useSharedValue(0);
  const mode = useSharedValue<'idle' | 'undecided' | 'page' | 'dismiss' | 'move'>('idle');
  /** 横滑从哪里开始 */
  const fromX = useSharedValue(0);
  /** 拖动 / 缩放开始时的位置 */
  const start = useSharedValue({ scale: 1, tx: 0, ty: 0, focalX: 0, focalY: 0 });
  const pinching = useSharedValue(false);

  /** 连续页位 0 → count − 1（缩略图条跟着它走） */
  const progress = useDerivedValue(() => (width > 0 ? Math.min(last, Math.max(0, anchor - x.get() / width)) : anchor), [width, last, anchor]);
  useAnimatedReaction(
    () => Math.round(progress.get()),
    (page, previous) => {
      if (previous != null && page !== previous) {
        scale.set(1);
        tx.set(0);
        ty.set(0);
        runOnJS(onPageChange)(page);
      }
    },
  );
  useAnimatedReaction(
    () => scale.get() > ZOOMED,
    (zoomed, previous) => {
      if (previous != null && zoomed !== previous) runOnJS(onZoomChange)(zoomed);
    },
  );
  /** 0 = 原位，1 = 背景全透明 */
  const dismissal = useDerivedValue(
    () => Math.max(leaving.get(), Math.min(1, Math.hypot(dragX.get(), dragY.get()) / (height * FADE_DISTANCE_RATIO))),
    [height],
  );

  const shownFrame = () => {
    'worklet';
    return frames[Math.round(progress.get())];
  };
  /** 铺满屏幕要放大多少 */
  const fillScale = (frame: PhotoFrameSize) => {
    'worklet';
    return Math.max(width / frame.width, height / frame.height);
  };
  /** 放大到 next，图的边缘不离开屏幕边 */
  const settleZoom = (frame: PhotoFrameSize, next: number, nextX: number, nextY: number) => {
    'worklet';
    const timing = { duration: MOTION_DURATION.base, easing: MOTION_EASING.decelerate };
    scale.set(withTiming(next, timing));
    tx.set(withTiming(clamp(nextX, panLimit(frame.width * next, width)), timing));
    ty.set(withTiming(clamp(nextY, panLimit(frame.height * next, height)), timing));
  };

  const pan = Gesture.Pan()
    .enabled(!locked)
    .maxPointers(1)
    .minDistance(PAN_MIN_DISTANCE)
    .onStart(() => {
      if (pinching.get() || leaving.get() > 0) {
        mode.set('idle');
        return;
      }
      if (scale.get() > ZOOMED) {
        cancelAnimation(tx);
        cancelAnimation(ty);
        start.set({ scale: scale.get(), tx: tx.get(), ty: ty.get(), focalX: 0, focalY: 0 });
        mode.set('move');
        return;
      }
      cancelAnimation(x);
      fromX.set(x.get());
      mode.set('undecided');
    })
    .onUpdate((e) => {
      const { translationX, translationY } = e;
      if (mode.get() === 'move') {
        const frame = shownFrame();
        if (frame == null) return;
        tx.set(resist(start.get().tx + translationX, panLimit(frame.width * scale.get(), width)));
        ty.set(resist(start.get().ty + translationY, panLimit(frame.height * scale.get(), height)));
        return;
      }
      if (mode.get() === 'undecided') {
        // 激活那一刻位移从 0 重新算，等真的动了再分横竖
        if (Math.hypot(translationX, translationY) < DECIDE_DISTANCE) return;
        const page = Math.round(progress.get());
        const outward = translationX > 0 ? page <= 0 : page >= last;
        mode.set(Math.abs(translationX) > Math.abs(translationY) && !outward ? 'page' : 'dismiss');
      }
      if (mode.get() === 'page') x.set(Math.min(maxX, Math.max(minX, fromX.get() + translationX)));
      else if (mode.get() === 'dismiss') {
        dragX.set(translationX);
        dragY.set(translationY);
      }
    })
    .onFinalize((e, success) => {
      const current = mode.get();
      mode.set('idle');
      if (current === 'move') {
        const frame = shownFrame();
        // 第二根手指下来转成缩放时，位置交给缩放
        if (frame == null || pinching.get()) return;
        const limitX = panLimit(frame.width * scale.get(), width);
        const limitY = panLimit(frame.height * scale.get(), height);
        tx.set(Math.abs(tx.get()) > limitX ? withTiming(clamp(tx.get(), limitX)) : withDecay({ velocity: e.velocityX, clamp: [-limitX, limitX] }));
        ty.set(Math.abs(ty.get()) > limitY ? withTiming(clamp(ty.get(), limitY)) : withDecay({ velocity: e.velocityY, clamp: [-limitY, limitY] }));
        return;
      }
      if (current === 'page') {
        const from = Math.round(anchor - fromX.get() / width);
        const moved = e.translationX / width;
        const forward = moved < -PAGE_DISTANCE_RATIO || e.velocityX < -PAGE_VELOCITY;
        const backward = moved > PAGE_DISTANCE_RATIO || e.velocityX > PAGE_VELOCITY;
        const target = !success || forward === backward ? from : forward ? from + 1 : from - 1;
        x.set(withSpring((Math.min(last, Math.max(0, target)) - anchor) * -width, MOTION_SPRING.settle));
        return;
      }
      // 翻页弹簧没走完又拖（改判成返回、或没动出方向）：停在两张中间的吸回整页
      if (current === 'dismiss' || current === 'undecided') x.set(withSpring((Math.round(progress.get()) - anchor) * -width, MOTION_SPRING.settle));
      if (current !== 'dismiss') return;
      const distance = Math.hypot(dragX.get(), dragY.get());
      const speed = Math.hypot(e.velocityX, e.velocityY);
      // 往回甩（速度和拖出去的方向相反）是反悔，不退出
      const returning = e.velocityX * dragX.get() + e.velocityY * dragY.get() < 0;
      if (!success || returning || (distance < DISMISS_DISTANCE && speed < DISMISS_VELOCITY)) {
        dragX.set(withTiming(0, { duration: MOTION_DURATION.base, easing: MOTION_EASING.decelerate }));
        dragY.set(withTiming(0, { duration: MOTION_DURATION.base, easing: MOTION_EASING.decelerate }));
        return;
      }
      const reach = 1 + DISMISS_FLING / Math.max(1, distance);
      dragX.set(withTiming(dragX.get() * reach, { duration: MOTION_DURATION.fast }));
      dragY.set(withTiming(dragY.get() * reach, { duration: MOTION_DURATION.fast }));
      leaving.set(
        withTiming(1, { duration: MOTION_DURATION.fast }, (done) => {
          if (done) runOnJS(onDismiss)();
        }),
      );
    });

  const pinch = Gesture.Pinch()
    .enabled(!locked)
    .onStart((e) => {
      if (leaving.get() > 0 || !shownFrame()?.zoomable) return;
      pinching.set(true);
      cancelAnimation(scale);
      cancelAnimation(tx);
      cancelAnimation(ty);
      start.set({ scale: scale.get(), tx: tx.get(), ty: ty.get(), focalX: e.focalX - width / 2, focalY: e.focalY - height / 2 });
    })
    .onUpdate((e) => {
      const frame = shownFrame();
      if (!pinching.get() || frame == null) return;
      const from = start.get();
      const next = Math.min(Math.max(MAX_SCALE, fillScale(frame) * 2), Math.max(PINCH_MIN_SCALE, from.scale * e.scale));
      // 起始焦点下的那一点跟着现在的焦点走
      const ratio = next / from.scale;
      scale.set(next);
      tx.set(e.focalX - width / 2 - (from.focalX - from.tx) * ratio);
      ty.set(e.focalY - height / 2 - (from.focalY - from.ty) * ratio);
    })
    .onFinalize(() => {
      if (!pinching.get()) return;
      pinching.set(false);
      const frame = shownFrame();
      if (frame == null) return;
      if (scale.get() <= ZOOMED) settleZoom(frame, 1, 0, 0);
      else settleZoom(frame, scale.get(), tx.get(), ty.get());
    });

  const doubleTap = Gesture.Tap()
    .enabled(!locked)
    .numberOfTaps(2)
    .maxDelay(DOUBLE_TAP_DELAY_MS)
    .maxDistance(DOUBLE_TAP_MAX_DISTANCE)
    .onEnd((e, success) => {
      const frame = shownFrame();
      if (!success || frame == null || !frame.zoomable || leaving.get() > 0) return;
      if (scale.get() > ZOOMED) {
        settleZoom(frame, 1, 0, 0);
        return;
      }
      const fill = fillScale(frame);
      const next = fill > DOUBLE_TAP_FILL_MIN ? fill : DOUBLE_TAP_SCALE;
      // 点的那个位置放大后还在原处
      settleZoom(frame, next, (e.x - width / 2) * (1 - next), (e.y - height / 2) * (1 - next));
    });
  const tap = Gesture.Tap()
    .maxDuration(TAP_MAX_MS)
    .maxDistance(TAP_MAX_DISTANCE)
    .onEnd((_e, success) => {
      if (success && leaving.get() === 0) runOnJS(onTap)();
    });
  const longPress = Gesture.LongPress()
    .enabled(!locked)
    .minDuration(MEDIA_LONG_PRESS_MS)
    .maxDistance(TAP_MAX_DISTANCE)
    .onStart(() => {
      if (!pinching.get()) runOnJS(onLongPress)();
    });

  return {
    gesture: Gesture.Simultaneous(pinch, Gesture.Race(pan, Gesture.Exclusive(longPress, doubleTap, tap))),
    x,
    dragX,
    dragY,
    scale,
    tx,
    ty,
    dismissal,
    progress,
    /** 点 / 拖缩略图条：直接换过去，不横滑 */
    goToPage: (page: number) => x.set((Math.min(last, Math.max(0, page)) - anchor) * -width),
  };
}
