/**
 * 全局提示条（m2207 AppToast），挂在 App 根部，读 state/toastStore。
 * - overlay：铺满、paddingTop = 顶部安全区 + spacing.md、水平居中、zIndex 99999、box-none
 * - toast（纯文字态）：maxWidth 230、圆角 full、底 colors.surfacePage、0.5 描边 surfaceBorder、
 *   paddingVertical xs 8、左右 md 16、gap sm 12、shadows.raised
 * - iconCircle：24 圆、底 colors.actionPrimary，里面 18 的图标（colors.onAction）；loading 态是 16 的 LogoSpinner
 * - text：typography.subtext1Medium、colors.textPrimary、paddingTop 1、单行
 * - 本版（2026-12-23）：能点的（onPress）句尾写着点了会怎样，不能被省略号截掉，所以放宽、最多两行
 * - 动画（原 AppToastTsx1）：opacity 0→1、translateY -12→0、scale 0.985→1；
 *   进场 170ms bezier(0.22,1,0.36,1)，退场 140ms bezier(0.4,0,1,1)
 */
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { useToastStore, type ToastVariant } from '../state/toastStore';
import { createLucideIcon } from './icons/createLucideIcon';
import { CloseIcon } from './icons/AppIcons';
import { CheckIcon } from './icons/SvgIcons';
import { LogoSpinner } from './LogoSpinner';
import { MOTION_DURATION, MOTION_EASING } from '../theme/motion';

/** m2134 Info（lucide） */
const InfoIcon = createLucideIcon('Info', [
  ['circle', { cx: '12', cy: '12', r: '10' }],
  ['path', { d: 'M12 16v-4' }],
  ['path', { d: 'M12 8h.01' }],
]);

const ENTER_MS = MOTION_DURATION.base;
const EXIT_MS = MOTION_DURATION.fast;
const ENTER_EASING = MOTION_EASING.emphasized;
const EXIT_EASING = MOTION_EASING.accelerate;

function ToastIcon({ variant, color }: { variant: ToastVariant; color: string }) {
  switch (variant) {
    case 'success':
      return <CheckIcon size={20} color={color} />;
    case 'error':
      return <CloseIcon size={20} color={color} />;
    case 'info':
      return <InfoIcon size={20} color={color} />;
    case 'loading':
      return <LogoSpinner size={16} tintColor={color} />;
  }
}

/**
 * inSheet：放在全屏面板里的那一份（发帖弹窗 / 相册弹窗，2026-12-03）。TrueSheet 挂在 android.R.id.content 上、
 * 比 React 根视图高一层，App 根部这份会被面板压住；面板内容本来就从状态栏下面开始，所以不再加顶部安全区。
 */
export function AppToast({ inSheet = false }: { inSheet?: boolean }) {
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const toast = useToastStore((s) => s.toast);
  const isVisible = useToastStore((s) => s.isVisible);
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(
      withTiming(isVisible ? 1 : 0, {
        duration: isVisible ? ENTER_MS : EXIT_MS,
        easing: isVisible ? ENTER_EASING : EXIT_EASING,
      }),
    );
  }, [isVisible, toast?.id, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: interpolate(progress.get(), [0, 1], [-12, 0]) }, { scale: interpolate(progress.get(), [0, 1], [0.985, 1]) }],
  }));

  if (toast == null) return null;

  const body = (
    <Animated.View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.toast, toast.onPress ? styles.pressable : null, animatedStyle]}>
      <View style={styles.iconCircle}>
        <ToastIcon variant={toast.variant} color={theme.colors.onAction} />
      </View>
      <Text numberOfLines={toast.onPress ? 2 : 1} style={styles.text}>
        {toast.text}
      </Text>
    </Animated.View>
  );
  const onPress = toast.onPress;
  return (
    <View pointerEvents="box-none" style={[styles.overlay, { paddingTop: (inSheet ? 0 : insets.top) + theme.spacing.md }]}>
      {onPress ? (
        // 点按整条（m1785 上传成功提示点了跳合集）：先收起再执行
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            useToastStore.getState().hideToast();
            onPress();
          }}
        >
          {body}
        </Pressable>
      ) : (
        body
      )}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    zIndex: 99999,
  },
  toast: {
    maxWidth: 230,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfacePage,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    paddingVertical: theme.spacing.xs,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    filter: [{ dropShadow: theme.shadows.raised }],
    zIndex: 99999,
  },
  pressable: { maxWidth: 340 },
  iconCircle: {
    width: 24,
    height: 24,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.actionPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  text: {
    ...theme.typography.subtext1Medium,
    color: theme.colors.textPrimary,
    paddingTop: theme.spacing.xxxs,
    flexShrink: 1,
  },
}));
