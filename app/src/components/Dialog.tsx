/**
 * 居中对话框（m2778 Dialog：Root / Trigger / Content / Header / Title / Description / Footer / Close）。
 * 这里把 Root + Content 合成一个受控组件，Trigger 由调用方自己放。
 * - pressable：flex 1、居中、padding spacing.md；backdrop：铺满、colors.scrim，点了关闭
 * - content：底 colors.surfacePage、圆角 xxl、padding lg、width 100%、maxWidth 400
 * - header：marginBottom sm
 * - title：heading.lg 的字号 / 字重、colors.textPrimary、marginBottom sm
 * - description：large 的字号 / 字重、colors.textTertiary
 * - footer：marginTop sm、row、gap xs、靠右
 * - closeButton（本版 2026-12-24）：右上角一个关闭叉，内容里没有「取消」按钮的对话框用
 * - 键盘弹出时整个对话框往上挪半个键盘高，仍在剩下的空间正中（本版 2026-12-24）
 * 动画（m2778 DialogContent）：Modal animationType 'none'；遮罩 FadeIn 140 / FadeOut 100；
 * 参考版 DialogContent 用 useState(false) + Modal onShow 置 true，窗口真正显示后才挂载遮罩和内容，
 * 避免 Modal 窗口首帧按非透明状态栏布局、下一帧再重排造成的跳动。
 * 内容 DialogTsx1 进场：opacity 0→1 withTiming 140，scale 0.97→1 withSpring
 * {stiffness 850, damping 60, mass 0.7, overshootClamping}；DialogTsx2 出场：opacity / scale 0.97 各 100ms（见 dialogMotion.ts，web 版 dialogMotion.web.ts）。
 * web 上关闭时 Modal 多留到出场动画放完（useModalPresence），手势根视图跟着 Modal 留着：出场动画的克隆节点挂在它下面。
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeOut, useAnimatedStyle } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { MOTION_DURATION } from '../theme/motion';
import { CustomPressable } from './CustomPressable';
import { dialogContentEntering, dialogContentExiting } from './dialogMotion';
import { CloseIcon } from './icons/AppIcons';
import { useModalPresence } from './useModalPresence';

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void; closeButton?: boolean; children: ReactNode };

export function Dialog({ open, onOpenChange, closeButton = false, children }: DialogProps) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const { height: keyboardHeight } = useReanimatedKeyboardAnimation();
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: keyboardHeight.get() / 2 }] }));
  const close = () => onOpenChange(false);
  const { modalVisible, contentPresent } = useModalPresence(open, MOTION_DURATION.fast);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!modalVisible) setShown(false);
  }, [modalVisible]);
  return (
    <Modal
      visible={modalVisible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={() => setShown(true)}
      onRequestClose={close}
    >
      {shown ? (
        // Modal 在安卓上是独立窗口，接不到 App 根部的手势根视图：按钮（Button → CustomPressable，手势库的 Pressable）要这一层才点得动
        // （38d95dac 把 CustomPressable 换成手势库后，所有提示框按钮都点不动，2026-12-03 用户「不保存」卡死）
        <GestureHandlerRootView style={styles.pressable}>
          {contentPresent ? (
            <>
              <Animated.View entering={FadeIn.duration(MOTION_DURATION.fast)} exiting={FadeOut.duration(MOTION_DURATION.fast)} style={styles.backdrop}>
                <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button" accessibilityLabel={t('a11y.close')} />
              </Animated.View>
              <Animated.View pointerEvents="box-none" style={[LIFT, lift]}>
                {/* web 上进场放完，动画库会把这一层的高度写死；底色放在里面一层，内容变高变矮时框才跟着变、仍在正中 */}
                <Animated.View pointerEvents="box-none" entering={dialogContentEntering} exiting={dialogContentExiting} style={MOTION}>
                  <View style={styles.content}>
                    {children}
                    {closeButton ? (
                      <CustomPressable testID="dialog.close" accessibilityRole="button" accessibilityLabel={t('a11y.close')} onPress={close} style={CLOSE}>
                        <CloseIcon size={24} color={theme.colors.textSecondary} />
                      </CustomPressable>
                    ) : null}
                  </View>
                </Animated.View>
              </Animated.View>
            </>
          ) : null}
        </GestureHandlerRootView>
      ) : null}
    </Modal>
  );
}

export function DialogHeader({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <View style={[styles.header, style]}>{children}</View>;
}

export function DialogTitle({ style, children }: { style?: StyleProp<TextStyle>; children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={[styles.title, style]}>
      {children}
    </Text>
  );
}

export function DialogDescription({ style, children }: { style?: StyleProp<TextStyle>; children: ReactNode }) {
  return <Text style={[styles.description, style]}>{children}</Text>;
}

export function DialogFooter({ children }: { children: ReactNode }) {
  return <View style={styles.footer}>{children}</View>;
}

/** 动画组件的样式用普通对象 */
const LIFT = { width: '100%', alignItems: 'center' } as const;
const MOTION = { width: '100%', maxWidth: 400, justifyContent: 'center' } as const;
const CLOSE = { position: 'absolute', top: 12, right: 12, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' } as const;

const styles = StyleSheet.create((theme) => ({
  pressable: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.md,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: theme.colors.scrim,
  },
  content: {
    // 单独的窗口，模糊不到背后：用弹层的同色实底
    backgroundColor: theme.colors.surfaceSheet,
    borderRadius: theme.borderRadius.xxl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    padding: theme.spacing.lg,
  },
  header: {
    marginBottom: theme.spacing.sm,
  },
  title: {
    ...theme.typography.headline2,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.sm,
    textAlign: 'center',
  },
  description: {
    ...theme.typography.body,
    color: theme.colors.textTertiary,
    textAlign: 'center',
  },
  footer: {
    marginTop: theme.spacing.sm,
    flexDirection: 'row',
    gap: theme.spacing.xs,
    justifyContent: 'flex-end',
  },
}));
