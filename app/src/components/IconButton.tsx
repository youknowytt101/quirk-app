/**
 * 对应m2251 IconButton：CustomPressable 包一个图标，loading 时换成 LogoSpinner。
 * 默认 variant='transparent'、size='regular'（40×40）。
 */
import type { ReactNode, Ref } from 'react';
import { type StyleProp, type ViewStyle, type ViewInstance } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { CustomPressable } from './CustomPressable';
import { LogoSpinner } from './LogoSpinner';

export type IconButtonVariant = 'transparent' | 'primary' | 'secondary' | 'outline';
export type IconButtonSize = 'extraSmall' | 'small' | 'regular' | 'large';

/** m2251 的 SPINNER_SIZE_BY_BUTTON_SIZE */
const SPINNER_SIZE: Record<IconButtonSize, number> = {
  extraSmall: 12,
  small: 14,
  regular: 16,
  large: 18,
};

export type IconButtonProps = {
  ref?: Ref<ViewInstance>;
  Icon?: ReactNode;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  loading?: boolean;
  disabled?: boolean;
  focusable?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
};

export function IconButton({
  ref,
  Icon,
  variant = 'transparent',
  size = 'regular',
  loading = false,
  disabled,
  focusable,
  onPress,
  style,
  accessibilityLabel,
  testID,
}: IconButtonProps) {
  styles.useVariants({ size, variant });

  return (
    <CustomPressable
      ref={ref}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      focusable={focusable}
      testID={testID}
      disabled={disabled || loading}
      style={[styles.container, style]}
    >
      {loading ? <LogoSpinner size={SPINNER_SIZE[size]} /> : Icon}
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: theme.borderRadius.full,
    variants: {
      size: {
        extraSmall: { width: 24, height: 24 },
        small: { width: 28, height: 28 },
        regular: { width: 40, height: 40 },
        large: { width: 48, height: 48 },
      },
      variant: {
        transparent: { backgroundColor: 'transparent' },
        primary: { backgroundColor: theme.colors.actionPrimary },
        secondary: { backgroundColor: theme.colors.surfaceControl },
        outline: {
          backgroundColor: 'transparent',
          borderWidth: 1,
          borderColor: theme.colors.border,
        },
      },
    },
  },
}));
