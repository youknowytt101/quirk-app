/**
 * 对应m1314 Button。
 * - 结构：CustomPressable > View.textContainer(横排 gap 4) > [左图标 20×20] + Text(单行)
 * - 尺寸来自参考版样式表；变体、禁用色按 DESIGN.md 3.1（次要和危险按钮的底是半透明灰，放在页面、卡片、弹层上都看得见）
 * - backgroundColor / textColor 覆盖值用 withTiming 200ms 过渡（原 worklet ButtonTsx1/ButtonTsx2）
 * - 默认 variant=primary、size=large、fitContent=false、fullWidth=false（原组件默认参数）
 */
import type { ReactNode, Ref } from 'react';
import { type StyleProp, type TextStyle, View, type ViewStyle, type ViewInstance } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from './CustomPressable';
import { LogoSpinner } from './LogoSpinner';
import { MOTION_DURATION } from '../theme/motion';

export type ButtonVariant = 'primary' | 'secondary' | 'sheetFilled' | 'outline' | 'destructive';
export type ButtonSize = 'extraSmall' | 'small' | 'regular' | 'large' | 'extraLarge';

export type ButtonProps = {
  ref?: Ref<ViewInstance>;
  text?: string;
  icon?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  focusable?: boolean;
  onPressIn?: () => void;
  onPressOut?: () => void;
  fitContent?: boolean;
  fullWidth?: boolean;
  haptics?: boolean;
  leftIcon?: ReactNode;
  backgroundColor?: string;
  textColor?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
};

const COLOR_TRANSITION_MS = MOTION_DURATION.base;

export function Button({
  ref,
  text,
  icon = false,
  variant = 'primary',
  size = 'large',
  disabled = false,
  loading = false,
  focusable,
  onPressIn,
  onPressOut,
  fitContent = false,
  fullWidth = false,
  haptics,
  leftIcon,
  backgroundColor,
  textColor,
  style,
  textStyle,
  onPress,
  accessibilityLabel,
  testID,
}: ButtonProps) {
  const { theme } = useUnistyles();
  styles.useVariants({ size, fitContent, fullWidth, icon });

  // 颜色要交给 withTiming 过渡，所以在 JS 里算，样式表里只有尺寸
  const c = theme.colors;
  const bgByVariant: Record<ButtonVariant, string> = {
    primary: c.actionPrimary,
    secondary: c.surfaceControl,
    sheetFilled: c.surfaceSheet,
    outline: 'transparent',
    destructive: c.surfaceControl,
  };
  const textByVariant: Record<ButtonVariant, string> = {
    primary: c.onAction,
    secondary: c.textPrimary,
    sheetFilled: c.textPrimary,
    outline: c.textPrimary,
    destructive: c.danger,
  };
  // 禁用：所有变体都是灰底灰字（DESIGN.md 3.1）。加载中不算禁用的样子，保持原来的底色，只把字换成转圈
  const dimmed = disabled && !loading;
  const baseBg = dimmed ? c.surfaceControl : bgByVariant[variant];
  const baseText = dimmed ? c.textTertiary : textByVariant[variant];
  const bgTarget = dimmed ? baseBg : (backgroundColor ?? baseBg);
  const textTarget = dimmed ? baseText : (textColor ?? baseText);

  const bgStyle = useAnimatedStyle(() => ({
    backgroundColor: withTiming(bgTarget, { duration: COLOR_TRANSITION_MS }),
  }));
  const colorStyle = useAnimatedStyle(() => ({
    color: withTiming(textTarget, { duration: COLOR_TRANSITION_MS }),
  }));

  return (
    <CustomPressable
      ref={ref}
      haptics={haptics}
      disabled={disabled || loading}
      focusable={focusable}
      onPress={onPress}
      onPressIn={onPressIn ? () => onPressIn() : undefined}
      onPressOut={onPressOut ? () => onPressOut() : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? text}
      accessibilityState={{ disabled }}
      testID={testID}
      style={[styles.button, variant === 'outline' && !dimmed && styles.outline, bgStyle as StyleProp<ViewStyle>, style]}
    >
      <View style={styles.textContainer}>
        {loading ? (
          // m1314：loading 时整块换成 LogoSpinner（m1319），颜色跟文字色
          <LogoSpinner size={20} tintColor={textTarget} />
        ) : (
          <>
            {leftIcon ? <View style={styles.leftIconContainer}>{leftIcon}</View> : null}
            {text ? (
              <Animated.Text style={[styles.text, colorStyle, textStyle]} numberOfLines={1}>
                {text}
              </Animated.Text>
            ) : null}
          </>
        )}
      </View>
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  button: {
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    borderRadius: theme.borderRadius.full,
    // KI-34：outline（borderWidth 1）切回无边框变体时，若只是去掉 borderWidth，Android 上按钮底色会盖住文字
    // （别人主页取消关注后 primary 按钮黑底黑字）。基础样式显式给 0，切换时是「设为 0」而不是「删掉属性」。
    borderWidth: 0,
    variants: {
      fullWidth: { true: { width: '100%' }, false: {} },
      size: {
        extraSmall: { height: 28, paddingHorizontal: theme.spacing.xs },
        small: { height: 34, paddingHorizontal: theme.spacing.sm },
        regular: { height: 40, paddingHorizontal: theme.spacing.md },
        large: { height: 48, paddingHorizontal: theme.spacing.lg },
        extraLarge: { height: 56, paddingHorizontal: theme.spacing.xl },
      },
      fitContent: { true: { alignSelf: 'center' }, false: {} },
      icon: { true: { paddingHorizontal: 0, aspectRatio: 1 }, false: {} },
    },
  },
  textContainer: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  leftIconContainer: { width: 20, height: 20, justifyContent: 'center', alignItems: 'center' },
  text: { ...theme.typography.subtext1Bold },
  outline: { borderWidth: 1, borderColor: theme.colors.border },
}));
