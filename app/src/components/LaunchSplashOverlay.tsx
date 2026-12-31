/**
 * 启动遮罩，对应m2053 LaunchSplashOverlay。
 *
 * 参考版结构（m2053 符号化，样式见 work/data/stylesheets.json "2053"）：
 *   Animated.View[overlay + Tsx2(opacity)] accessibilityViewIsModal onLayout={…}
 *     Animated.View[Tsx3：opacity = symbolOpacity、scale = artworkScale] pointerEvents="none"
 *       ThemeLottieView testID="launch-symbol" source={m2054 Symbol_Multiply_Cropped}
 *         speed={1.25} loop={…} autoPlay={…} progress={…} style={symbol}
 *     Animated.View[wordmark + Tsx4：scale = artworkScale] pointerEvents="none"
 *       Image source={m2055 assets_splash_wordmark} style={wordmarkImage} resizeMode="contain"
 *   overlay = {...absoluteFill, backgroundColor 浅色 #FFFFFF / 深色 #141414, 居中, zIndex 1000}
 *   symbol = {width 80, height 88}
 *   wordmark = {position absolute, bottom 48, width 142, height 24}
 *   wordmarkImage = {width '100%', height '100%', tintColor 浅色 #0D0D0D / 深色 #FFFFFF}
 *
 * 模块常量（m2053 闭包 slot10-slot17，逐字）：
 *   LOTTIE_SPEED 1.25、CHECKPOINT_FRAME = Math.round(lottie.op × 0.4)、PAUSE_MS 100、
 *   WATCHDOG_GRACE_MS 500、EXIT_DURATION_MS 400、SYMBOL_FADE_MS 250、
 *   NATIVE_SPLASH_HIDE_MS 500、HAPTIC_FRAMES [0, 12, 24]
 * m2054 的 fr = 60、op = 146，所以 CHECKPOINT_FRAME = round(58.4) = 58。
 *
 * 分段播放（m2053 t3）：phase 'checkpoint' → 'pause' → 'tail' → 'fallback'
 *   'checkpoint'：play(0, CHECKPOINT_FRAME)
 *   'pause'：setTimeout(PAUSE_MS) → animationDone = true、phase = 'tail'
 *   'tail'：play(CHECKPOINT_FRAME, op)
 *   每段都挂一个看门狗 setTimeout((to − from) / fr / LOTTIE_SPEED × 1000 + WATCHDOG_GRACE_MS)
 *     → animationDone = true、phase = 'fallback'
 *   'fallback' 时 lottie 改成 loop + autoPlay（reducedMotion 时都为 false）
 *   reducedMotion 时不播放，progress 固定 0.4
 * 触感（m2053 t5）：HAPTIC_FRAMES 各自在 frame / fr / LOTTIE_SPEED × 1000 ms 触发，
 *   即 0 / 160 / 320ms，下标 1 用 Soft，其余用 Medium。
 * 原生启动图（m2053 t1）：挂载后 NATIVE_SPLASH_HIDE_MS 没被退场提前关掉的话，自己 hideAsync。
 * 退场（m2053 t7，worklet 原文见 work/data/worklets/library/LaunchSplashOverlay.tsx__m2053.js）：
 *   appReady && (animationDone || reducedMotion) 时只跑一次：
 *     symbolOpacity  → withTiming(0,    {duration: 250})
 *     artworkScale   → withTiming(0.85, {duration: 400})
 *     overlayOpacity → withTiming(0,    {duration: 400, easing: Easing.out(Easing.ease)})，
 *                      完成回调 Tsx1 里 runOnJS(onFinish)
 *   三个共享值初值都是 1。
 *
 * **差异**：参考版 appReady 由 app 启动准备（会话恢复等）给出，本版没有那套流程，
 * 由 App.tsx 在挂载后立即置 true。
 */
import LottieView from 'lottie-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import * as SplashScreen from 'expo-splash-screen';
import Animated, { Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { ThemeLottieView } from './ThemeLottieView';
import launchSymbol from '../../assets/lottie/launch-symbol.json';

/** m2055 assets_splash_wordmark（与分享卡用的是同一张，复用，不另存一份） */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- React Native 静态资源只能用 require 引入
const WORDMARK = require('../../assets/images/share/wordmark-quirk.png');

/** m2053 slot10 */
const LOTTIE_SPEED = 1.25;
/** m2053 slot12 */
const PAUSE_MS = 100;
/** m2053 slot13 */
const WATCHDOG_GRACE_MS = 500;
/** m2053 slot14 */
const EXIT_DURATION_MS = 400;
/** m2053 slot15 */
const SYMBOL_FADE_MS = 250;
/** m2053 slot16 */
const NATIVE_SPLASH_HIDE_MS = 500;
/** m2053 slot17 */
const HAPTIC_FRAMES = [0, 12, 24];

/** m2054 的 fr / op */
const LOTTIE_FR = (launchSymbol as { fr: number }).fr;
const LOTTIE_OP = (launchSymbol as { op: number }).op;
/** m2053 slot11：Math.round(op × 0.4) */
const CHECKPOINT_FRAME = Math.round(LOTTIE_OP * 0.4);
/** reducedMotion 时钉住的帧（m2053 L1312） */
const REDUCED_MOTION_PROGRESS = 0.4;

type Phase = 'checkpoint' | 'pause' | 'tail' | 'fallback';

type Props = {
  /** m2053 props.appReady */
  appReady: boolean;
  /** m2053 props.onFinish：退场动画跑完后调用 */
  onFinish: () => void;
};

export function LaunchSplashOverlay({ appReady, onFinish }: Props) {
  const { theme } = useUnistyles();
  const reducedMotion = useReducedMotion();

  const overlayOpacity = useSharedValue(1);
  const symbolOpacity = useSharedValue(1);
  const artworkScale = useSharedValue(1);

  const lottieRef = useRef<LottieView>(null);
  const [loaded, setLoaded] = useState(false);
  const [phase, setPhase] = useState<Phase>('checkpoint');
  const [animationDone, setAnimationDone] = useState(false);
  const nativeSplashHidden = useRef(false);
  const exited = useRef(false);

  /** m2053 hideNativeSplash */
  const hideNativeSplash = useCallback(() => {
    if (nativeSplashHidden.current) return;
    nativeSplashHidden.current = true;
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  // m2053 t1：兜底关掉原生启动图
  useEffect(() => {
    const timeout = setTimeout(hideNativeSplash, NATIVE_SPLASH_HIDE_MS);
    return () => clearTimeout(timeout);
  }, [hideNativeSplash]);

  // m2053 t3：分段播放 + 看门狗
  useEffect(() => {
    if (reducedMotion || exited.current || phase === 'fallback') return;

    if (phase === 'pause') {
      const timeout = setTimeout(() => {
        setAnimationDone(true);
        setPhase('tail');
      }, PAUSE_MS);
      return () => clearTimeout(timeout);
    }

    const from = phase === 'checkpoint' ? 0 : CHECKPOINT_FRAME;
    const to = phase === 'checkpoint' ? CHECKPOINT_FRAME : LOTTIE_OP;
    if (loaded && lottieRef.current) lottieRef.current.play(from, to);

    const timeout = setTimeout(
      () => {
        setAnimationDone(true);
        setPhase('fallback');
      },
      ((to - from) / LOTTIE_FR / LOTTIE_SPEED) * 1000 + WATCHDOG_GRACE_MS,
    );
    return () => clearTimeout(timeout);
  }, [loaded, phase, reducedMotion]);

  // m2053 t5：按帧触发触感，下标 1 用 Soft
  useEffect(() => {
    if (!loaded || reducedMotion) return;
    const timeouts = HAPTIC_FRAMES.map((frame, index) =>
      setTimeout(
        () => {
          if (exited.current) return;
          Haptics.impactAsync(index !== 1 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
        },
        (frame / LOTTIE_FR / LOTTIE_SPEED) * 1000,
      ),
    );
    return () => timeouts.forEach(clearTimeout);
  }, [loaded, reducedMotion]);

  // m2053 t7：退场
  useEffect(() => {
    if (!appReady) return;
    if (!(animationDone || reducedMotion)) return;
    if (exited.current) return;
    exited.current = true;

    hideNativeSplash();
    lottieRef.current?.pause();

    if (reducedMotion) {
      onFinish();
      return;
    }

    symbolOpacity.set(withTiming(0, { duration: SYMBOL_FADE_MS }));
    artworkScale.set(withTiming(0.85, { duration: EXIT_DURATION_MS }));
    overlayOpacity.set(
      withTiming(
        0,
        { duration: EXIT_DURATION_MS, easing: Easing.out(Easing.ease) },
        // 原 LaunchSplashOverlayTsx1
        (finished) => {
          'worklet';
          if (finished) runOnJS(onFinish)();
        },
      ),
    );
  }, [animationDone, appReady, artworkScale, hideNativeSplash, onFinish, overlayOpacity, reducedMotion, symbolOpacity]);

  // 原 LaunchSplashOverlayTsx2
  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlayOpacity.get() }));
  // 原 LaunchSplashOverlayTsx3
  const symbolStyle = useAnimatedStyle(() => ({
    opacity: symbolOpacity.get(),
    transform: [{ scale: artworkScale.get() }],
  }));
  // 原 LaunchSplashOverlayTsx4
  const wordmarkStyle = useAnimatedStyle(() => ({
    transform: [{ scale: artworkScale.get() }],
  }));

  // m2053 L1294-L1312：fallback 段才 loop + autoPlay，reducedMotion 时钉住 0.4
  const isFallback = phase === 'fallback';

  return (
    <Animated.View style={[styles.overlay, overlayStyle]} accessibilityViewIsModal>
      <Animated.View style={symbolStyle} pointerEvents="none">
        <ThemeLottieView
          ref={lottieRef}
          testID="launch-symbol"
          source={launchSymbol}
          speed={LOTTIE_SPEED}
          loop={isFallback && !reducedMotion}
          autoPlay={isFallback && !reducedMotion}
          progress={reducedMotion ? REDUCED_MOTION_PROGRESS : undefined}
          onAnimationLoaded={() => setLoaded(true)}
          onAnimationFinish={() => {
            if (phase === 'checkpoint') setPhase('pause');
            else if (phase === 'tail') setAnimationDone(true);
          }}
          onAnimationFailure={() => {
            setAnimationDone(true);
            setPhase('fallback');
          }}
          style={styles.symbol}
        />
      </Animated.View>
      <Animated.View style={[styles.wordmark, wordmarkStyle]} pointerEvents="none">
        {/* 参考版是 RN Image + style.tintColor；本版其余地方（m2168 分享卡）用的是 expo-image，
            RN Image 在这里没画出来，改用同一套 expo-image，tintColor / contentFit 走 props */}
        <Image source={WORDMARK} style={styles.wordmarkImage} tintColor={theme.colors.textPrimary} contentFit="contain" />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme) => ({
  // 参考版是 {...StyleSheet.absoluteFill, ...}，这里把 absoluteFill 展开写
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: theme.colors.surfacePage,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  symbol: { width: 80, height: 88 },
  // 参考版 bottom 48、width 142、height 24（QUIRK 字标）。2026-11-25 改名 Quirk 后字标是 QUIRK（432×108，字形单位 -91 ~ 715，Q 的尾巴在基线下）：
  // 字高不变（基线以上 715 单位仍约 24），图高 24 × 806 / 715 ≈ 27、宽 27 × 4 = 108，底边下移 76 单位 ≈ 2.5 让基线位置不变
  wordmark: { position: 'absolute', bottom: 45.5, width: 108, height: 27 },
  wordmarkImage: { width: '100%', height: '100%' },
}));
