/**
 * 盖在另一个面板上面的浮起小面板（2026-12-24 用户要求：评论面板里点三个点，评论面板不能收下去）。
 * 原生面板叠放时库会把下面那个面板推下去，所以这里不用原生面板，改用独立窗口（RN Modal）画一个一样的浮起弹层；下面的面板原地不动。
 * 只做 SheetFrame 浮起态用到的那部分。模糊不到下面的面板，用同色实底（同叠放时的原生面板）。网页版见 OverlaySheet.web.tsx。
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native-unistyles';

import { useSheetStore } from '../state/sheetStore';
import { MOTION_DURATION, MOTION_EASING } from '../theme/motion';
import { trackSheetDismiss } from './AppSheet';
import { GLASS_PANEL_INSET, GlassPanelBackdrop } from './GlassPanelBackdrop';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** 面板完全弹出（要自动聚焦输入框的） */
  onDidPresent?: () => void;
  /** 面板完全收起（收起动画放完） */
  onDidDismiss?: () => void;
  /** 安卓返回键；返回 true 表示处理掉了，面板不关 */
  onBackPress?: () => boolean;
  children: ReactNode;
};

export function OverlaySheet({ visible, onClose, onDidPresent, onDidDismiss, onBackPress, children }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  const progress = useSharedValue(0);
  const height = useSharedValue(0);
  const onDidDismissRef = useRef(onDidDismiss);
  onDidDismissRef.current = onDidDismiss;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  /** 排在收起后面的动作在等的那个 resolve */
  const done = useRef<(() => void) | null>(null);
  /** 打开面板数里算没算上自己（视频页按这个数暂停、登录页等它归零） */
  const counted = useRef(false);
  const release = useRef(() => {
    if (counted.current) {
      counted.current = false;
      useSheetStore.getState().sheetDidDismiss();
    }
    done.current?.();
    done.current = null;
  }).current;
  const finish = useRef(() => setMounted(false)).current;
  // 独立窗口撤掉后的下一帧才算收完：排在后面的动作（评论「回复」要聚焦输入框）这时原来的窗口才拿得到焦点
  useEffect(() => {
    if (mounted || !counted.current) return;
    const frame = requestAnimationFrame(() => {
      release();
      onDidDismissRef.current?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [mounted, release]);
  useEffect(() => release, [release]);
  // 登录弹层要弹出时关掉所有面板（state/sheetStore requestCloseAll），和 AppSheet 一样按用户关闭处理
  const closeAllRequest = useSheetStore((st) => st.closeAllRequest);
  const seenCloseAll = useRef(closeAllRequest);
  useEffect(() => {
    if (closeAllRequest === seenCloseAll.current) return;
    seenCloseAll.current = closeAllRequest;
    if (visible) onCloseRef.current();
  }, [closeAllRequest, visible]);
  const onDidPresentRef = useRef(onDidPresent);
  onDidPresentRef.current = onDidPresent;
  const presented = useRef(() => onDidPresentRef.current?.()).current;

  const wasVisible = useRef(false);
  useEffect(() => {
    if (visible) {
      if (!counted.current) {
        counted.current = true;
        useSheetStore.getState().sheetDidPresent();
      }
      wasVisible.current = true;
      progress.set(
        withTiming(1, { duration: MOTION_DURATION.base, easing: MOTION_EASING.decelerate }, (finished) => {
          if (finished) runOnJS(presented)();
        }),
      );
    } else if (wasVisible.current) {
      wasVisible.current = false;
      // 菜单项要等面板收完才执行（useAfterDismiss → afterSheetsDismissed）
      trackSheetDismiss(new Promise<void>((resolve) => (done.current = resolve)));
      progress.set(
        withTiming(0, { duration: MOTION_DURATION.base, easing: MOTION_EASING.accelerate }, (finished) => {
          if (finished) runOnJS(finish)();
        }),
      );
    }
  }, [visible, progress, finish, presented]);

  const { height: keyboardHeight } = useReanimatedKeyboardAnimation();
  const panelStyle = useAnimatedStyle(() => ({
    bottom: Math.max(insets.bottom + GLASS_PANEL_INSET, -keyboardHeight.get() + GLASS_PANEL_INSET),
    // 量到高度前画在屏幕外
    opacity: height.get() > 0 ? 1 : 0,
    transform: [{ translateY: (1 - progress.get()) * (height.get() + insets.bottom + GLASS_PANEL_INSET) }],
  }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));

  if (!mounted) return null;
  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (onBackPress?.() !== true) onClose();
      }}
    >
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View style={[styles.dim, dimStyle]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('a11y.close')} style={styles.fill} onPress={onClose} />
        </Animated.View>
        <Animated.View accessibilityViewIsModal style={[styles.panel, panelStyle]} onLayout={(e) => height.set(e.nativeEvent.layout.height)}>
          <GlassPanelBackdrop solid />
          <View style={styles.body}>{children}</View>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create((theme) => ({
  fill: { flex: 1 },
  dim: { ...StyleSheet.absoluteFillObject, backgroundColor: theme.colors.scrim },
  panel: { position: 'absolute', left: GLASS_PANEL_INSET, right: GLASS_PANEL_INSET, borderRadius: theme.borderRadius.xxl },
  body: { borderRadius: theme.borderRadius.xxl, overflow: 'hidden' },
}));
