/**
 * 自定义下拉刷新（m2461 CustomRefreshControl，worklet 源码见 work/data/worklets/library/CustomRefreshControl.tsx__m2461.js）。
 *
 * 结构：GestureDetector(Pan) > container(flex 1) > [指示器(absolute，top = spacing.lg + max(0, indicatorTopInset)) + 内容(flex 1，translateY = pullDistance)]。
 * 内容是 render 函数：拿到 { onScroll, scrollEventThrottle } 交给列表（参考版就是 children({ onScroll, scrollEventThrottle })）。
 *
 * 常量（m2461 模块闭包 slot11–19，名字按 worklet 闭包对象逐个对上）：
 *   DECISION_THRESHOLD 4、MAX_PULL_DISTANCE 112、REFRESH_TRIGGER_DISTANCE 84、REFRESH_HOLD_DISTANCE 60、
 *   PULL_RESISTANCE 0.5、RELEASE_ANIMATION_DURATION_MS 180、HOLD_ANIMATION_DURATION_MS 120、
 *   scrollEventThrottle 64、刷新结束后撤掉 pending 的延时 160ms。
 *   参考版录屏量到保持位移 156px = 59.4dp，与 REFRESH_HOLD_DISTANCE 60 吻合。
 *
 * 手势（Tsx10–12）：Pan.enabled(enabled && onRefresh).manualActivation(true).maxPointers(1)；
 *   onTouchesDown 记起点；onTouchesMove 位移超过 4 才判定一次：竖向、向下、列表在顶（scrollY ≤ 0.5）、不在刷新 → activate，否则 fail；
 *   onChange：pullDistance = clamp(translationY × 0.5, 0, 112)，首次超过 84 时 Light 触感；
 *   onEnd（Tsx8）：没在刷新且 ≥ 84 → pending、withTiming(60, 120ms)、触发 onRefresh；否则 withTiming(0, 180ms)；
 *   onFinalize（Tsx9）：复位判定；不在刷新就回 0。
 * 刷新态（Tsx3 / Tsx4）：isRefreshing || pending 变真 → 不足 60 时 withTiming(60, 120ms)；变假 → withTiming(0, 180ms)。
 * 指示器（Tsx7）：opacity [0,12,60]→[0,1,1]；scale [0,84]→[0.72,1]；translateY [0,84]→[-18,0]；
 *   pullDistance > 0 或刷新中才渲染 RefreshLoader，并让它播放（m2464 isRefreshIndicatorVisible）。
 *
 * 本版改动（2026-12-19 用户报：下拉时加载圈盖在内容上）：参考版指示器固定在 inset + spacing.lg、48 高，
 * 拉动中途和保持（60）时都会压到被拉下来的内容顶上。没给 indicatorTop 时改成「住在拉开的空隙里」：
 * 圈心始终在空隙正中（inset + pullDistance / 2），按空隙高度缩放（空隙 ≥ 48 + 上下各 6 才满尺寸，保持位 60 正好满），
 * 圈的上下沿永远不出空隙；拉开时跟着长出来、松手 / 刷完空隙合上时跟着缩回去淡出。
 * 给了 indicatorTop 的（主页：内容从屏幕最顶上开始，空隙在状态栏下面看不见）仍按参考版固定位置。
 * 给了 stretch 的（主页，2026-12-23 用户要求）：整页跟着手指往下走，松手就还原到 0，刷新中不停在保持位（圈照常显示）。
 * 位移写在 stretch 里，页面拿去让顶上的背景图放大、填住拉开的空隙。
 */
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  clamp,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useComposedEventHandler,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { useHapticsEnabled } from '../state/preferences';
import { RefreshLoader } from './RefreshLoader';
import { useWebVerticalPull } from './useWebVerticalPull';
import { MOTION_DURATION, MOTION_SPRING } from '../theme/motion';

const DECISION_THRESHOLD = 4;
export const REFRESH_MAX_PULL = 112;
const MAX_PULL_DISTANCE = REFRESH_MAX_PULL;
const REFRESH_TRIGGER_DISTANCE = 84;
const REFRESH_HOLD_DISTANCE = 60;
/** RefreshLoader 默认尺寸（RefreshLoader LOADER_SIZES.default） */
const INDICATOR_SIZE = 48;
/** 空隙模式下圈的上下至少各留这么多（见文件头本版改动）：48 + 2 × 6 = 保持位 60 */
const INDICATOR_GAP_MARGIN = (REFRESH_HOLD_DISTANCE - INDICATOR_SIZE) / 2;
const PULL_RESISTANCE = 0.5;
const RELEASE_ANIMATION_DURATION_MS = MOTION_DURATION.base;
const HOLD_ANIMATION_DURATION_MS = MOTION_DURATION.fast;
const SCROLL_EVENT_THROTTLE = 64;
const PENDING_CLEAR_DELAY_MS = 160;

type ScrollHandler = ReturnType<typeof useAnimatedScrollHandler>;

export function CustomRefreshControl({
  enabled = true,
  indicatorTopInset = 0,
  isRefreshing,
  onRefresh,
  onScroll,
  scrollY: externalScrollY,
  indicatorTop,
  haptics = true,
  disabled,
  stretch,
  children,
}: {
  enabled?: boolean;
  indicatorTopInset?: number;
  isRefreshing: boolean;
  onRefresh?: () => unknown;
  /** 页面自己的滚动处理（Reanimated 的 useAnimatedScrollHandler），与内部的合并 */
  onScroll?: ScrollHandler | null;
  /**
   * 以下给主页用（m3331 useProfilePullToRefresh，常量与 m2461 相同）：
   * scrollY 取当前标签页的滚动量；indicatorTop 直接给指示器 top（主页 = 顶部安全区 + spacing.lg）；
   * 主页拉过触发距离没有触感（m3331 Ts5 没有 triggerImpactFeedback）；disabled 为真时不接管手势
   */
  scrollY?: SharedValue<number>;
  indicatorTop?: number;
  haptics?: boolean;
  disabled?: SharedValue<boolean>;
  /** 给了就把内容的位移（0 ~ REFRESH_MAX_PULL）写在这里，松手还原、不等刷新完 */
  stretch?: SharedValue<number>;
  children: ReactNode | ((props: { onScroll: ScrollHandler; scrollEventThrottle: number }) => ReactNode);
}) {
  const hapticsEnabled = useHapticsEnabled();

  const sawRefreshing = useRef(false);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  const unmounted = useRef(false);
  useEffect(
    () => () => {
      unmounted.current = true;
      if (pendingTimer.current != null) clearTimeout(pendingTimer.current);
    },
    [],
  );

  const pullDistance = useSharedValue(0);
  const internalScrollY = useSharedValue(0);
  const scrollY = externalScrollY ?? internalScrollY;
  const isRefreshingSv = useSharedValue(isRefreshing);
  const isRefreshPendingSv = useSharedValue(false);
  const hasGestureDecision = useSharedValue(false);
  const hasTriggeredRefreshHaptic = useSharedValue(false);
  const startTouchX = useSharedValue(0);
  const startTouchY = useSharedValue(0);
  const [isPullIndicatorVisible, setIsPullIndicatorVisible] = useState(isRefreshing);

  const clearPendingTimer = useCallback(() => {
    if (pendingTimer.current != null) {
      clearTimeout(pendingTimer.current);
      pendingTimer.current = null;
    }
  }, []);

  // 原 t5：isRefreshing 同步到 UI 线程；看到外部刷新态后撤掉 pending
  useEffect(() => {
    isRefreshingSv.set(isRefreshing);
    if (isRefreshing) {
      sawRefreshing.current = true;
      clearPendingTimer();
      isRefreshPendingSv.set(false);
    } else if (sawRefreshing.current) {
      sawRefreshing.current = false;
      clearPendingTimer();
      isRefreshPendingSv.set(false);
    }
  }, [isRefreshing, isRefreshingSv, isRefreshPendingSv, clearPendingTimer]);

  // 原 t9 requestRefresh
  const requestRefresh = useCallback(() => {
    const handler = onRefreshRef.current;
    if (handler == null) {
      isRefreshPendingSv.set(false);
      return;
    }
    sawRefreshing.current = false;
    clearPendingTimer();
    Promise.resolve(handler()).finally(() => {
      if (sawRefreshing.current || unmounted.current) return;
      pendingTimer.current = setTimeout(() => {
        pendingTimer.current = null;
        if (!sawRefreshing.current) isRefreshPendingSv.set(false);
      }, PENDING_CLEAR_DELAY_MS);
    });
  }, [clearPendingTimer, isRefreshPendingSv]);

  const triggerImpact = useCallback(() => {
    if (hapticsEnabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, [hapticsEnabled]);

  // Tsx1 / Tsx2：指示器显隐
  useAnimatedReaction(
    () => pullDistance.get() > 0 || isRefreshPendingSv.get(),
    (visible, wasVisible) => {
      if (visible !== wasVisible) runOnJS(setIsPullIndicatorVisible)(visible);
    },
  );

  // Tsx3 / Tsx4：刷新态驱动保持 / 回弹
  useAnimatedReaction(
    () => isRefreshingSv.get() || isRefreshPendingSv.get(),
    (active, wasActive) => {
      if (active === wasActive) return;
      if (active) {
        if (pullDistance.get() >= REFRESH_HOLD_DISTANCE) return;
        pullDistance.set(withTiming(REFRESH_HOLD_DISTANCE, { duration: HOLD_ANIMATION_DURATION_MS }));
        return;
      }
      if (pullDistance.get() <= 0) return;
      pullDistance.set(withTiming(0, { duration: RELEASE_ANIMATION_DURATION_MS }));
    },
  );

  // Tsx5
  const internalScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(Math.max(event.contentOffset.y, 0));
  });
  const composedScroll = useComposedEventHandler([internalScroll, onScroll ?? null]) as ScrollHandler;

  const canRefresh = enabled && onRefresh != null;

  // 判定 / 拖动 / 松手 / 收尾：原生手势（Tsx10–12）和网页触摸（useWebVerticalPull）共用
  const canPull = (deltaY: number) => {
    'worklet';
    return canRefresh && disabled?.get() !== true && deltaY > 0 && scrollY.get() <= 0.5 && isRefreshingSv.get() === false && isRefreshPendingSv.get() === false;
  };
  const applyPull = (translationY: number) => {
    'worklet';
    if (isRefreshingSv.get() || isRefreshPendingSv.get()) {
      pullDistance.set(REFRESH_HOLD_DISTANCE);
      return;
    }
    const nextDistance = clamp(translationY * PULL_RESISTANCE, 0, MAX_PULL_DISTANCE);
    if (haptics && nextDistance >= REFRESH_TRIGGER_DISTANCE && hasTriggeredRefreshHaptic.get() === false) {
      hasTriggeredRefreshHaptic.set(true);
      runOnJS(triggerImpact)();
    }
    pullDistance.set(nextDistance);
    stretch?.set(nextDistance);
  };
  const endPull = () => {
    'worklet';
    const shouldRefresh = isRefreshingSv.get() === false && isRefreshPendingSv.get() === false && pullDistance.get() >= REFRESH_TRIGGER_DISTANCE;
    if (shouldRefresh) {
      isRefreshPendingSv.set(true);
      pullDistance.set(withTiming(REFRESH_HOLD_DISTANCE, { duration: HOLD_ANIMATION_DURATION_MS }));
      runOnJS(requestRefresh)();
      return;
    }
    pullDistance.set(withTiming(0, { duration: RELEASE_ANIMATION_DURATION_MS }));
  };
  const finalizePull = () => {
    'worklet';
    hasGestureDecision.set(false);
    hasTriggeredRefreshHaptic.set(false);
    if (stretch != null && stretch.get() > 0) stretch.set(withSpring(0, { ...MOTION_SPRING.settle, overshootClamping: true }));
    if (isRefreshingSv.get() || isRefreshPendingSv.get()) return;
    pullDistance.set(withTiming(0, { duration: RELEASE_ANIMATION_DURATION_MS }));
  };

  // 网页版（2026-12-10）：手势库的容器会让手机浏览器里列表滑不动，改听原生触摸事件（components/useWebVerticalPull.web.ts）；App 端为 undefined
  const webPullRef = useWebVerticalPull({
    decisionDistance: DECISION_THRESHOLD,
    shouldActivate: (dx, dy) => {
      hasTriggeredRefreshHaptic.set(false);
      return Math.abs(dy) > Math.abs(dx) && canPull(dy);
    },
    onMove: applyPull,
    onEnd: () => {
      endPull();
      finalizePull();
    },
  });

  const gesture = Gesture.Pan()
    .enabled(canRefresh)
    .manualActivation(true)
    .maxPointers(1)
    // Tsx12
    .onTouchesDown((event, state) => {
      const touch = event.changedTouches[0];
      startTouchX.set(touch?.x ?? 0);
      startTouchY.set(touch?.y ?? 0);
      hasGestureDecision.set(false);
      hasTriggeredRefreshHaptic.set(false);
      state.begin();
    })
    // Tsx11
    .onTouchesMove((event, state) => {
      if (hasGestureDecision.get()) return;
      const touch = event.changedTouches[0];
      if (touch == null) return;
      const deltaX = touch.x - startTouchX.get();
      const deltaY = touch.y - startTouchY.get();
      if (Math.abs(deltaX) < DECISION_THRESHOLD && Math.abs(deltaY) < DECISION_THRESHOLD) return;
      hasGestureDecision.set(true);
      const isVerticalGesture = Math.abs(deltaY) > Math.abs(deltaX);
      if (isVerticalGesture && canPull(deltaY)) {
        state.activate();
        return;
      }
      state.fail();
    })
    // Tsx10
    .onChange((event) => {
      applyPull(event.translationY);
    })
    // Tsx8
    .onEnd(() => {
      endPull();
    })
    // Tsx9
    .onFinalize(() => {
      finalizePull();
    });

  // Tsx6
  const contentStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (stretch ?? pullDistance).get() }] }));
  // 空隙模式（见文件头本版改动）：没给 indicatorTop 时圈住在 inset 和被拉下来的内容之间
  const followsGap = indicatorTop == null;
  // Tsx7
  const indicatorStyle = useAnimatedStyle(() => {
    const distance = pullDistance.get();
    if (followsGap) {
      return {
        opacity: interpolate(distance, [0, INDICATOR_SIZE / 2, REFRESH_HOLD_DISTANCE], [0, 1, 1], Extrapolation.CLAMP),
        transform: [{ translateY: distance / 2 - INDICATOR_SIZE / 2 }, { scale: clamp(distance / (INDICATOR_SIZE + INDICATOR_GAP_MARGIN * 2), 0, 1) }],
      };
    }
    return {
      opacity: interpolate(distance, [0, 12, REFRESH_HOLD_DISTANCE], [0, 1, 1], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(distance, [0, REFRESH_TRIGGER_DISTANCE], [-18, 0], Extrapolation.CLAMP) },
        { scale: interpolate(distance, [0, REFRESH_TRIGGER_DISTANCE], [0.72, 1], Extrapolation.CLAMP) },
      ],
    };
  });

  const indicatorVisible = isPullIndicatorVisible || isRefreshing;

  const body = (
    <View ref={webPullRef} style={styles.container}>
      <Animated.View
        pointerEvents="none"
        style={[indicatorTop == null ? styles.gapIndicator(Math.max(0, indicatorTopInset)) : styles.pullIndicator(indicatorTop), indicatorStyle]}
      >
        {indicatorVisible ? <RefreshLoader /> : null}
      </Animated.View>
      <Animated.View testID="refresh-control-content" style={[styles.content, contentStyle]}>
        {typeof children === 'function' ? children({ onScroll: composedScroll, scrollEventThrottle: SCROLL_EVENT_THROTTLE }) : children}
      </Animated.View>
    </View>
  );
  return webPullRef ? body : <GestureDetector gesture={gesture}>{body}</GestureDetector>;
}

const styles = StyleSheet.create(() => ({
  container: { flex: 1 },
  content: { flex: 1 },
  pullIndicator: (top: number) => ({
    position: 'absolute',
    top,
    left: 0,
    right: 0,
    zIndex: 20,
    alignItems: 'center',
    justifyContent: 'center',
  }),
  // 空隙模式：一个圈高，顶边对齐内容原来的顶边（inset），位置和缩放全由 indicatorStyle 给
  gapIndicator: (top: number) => ({
    position: 'absolute',
    top,
    left: 0,
    right: 0,
    height: INDICATOR_SIZE,
    zIndex: 20,
    alignItems: 'center',
    justifyContent: 'center',
  }),
}));
