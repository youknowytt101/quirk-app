/**
 * 对应m2274 OnboardingFooter：吸底的主按钮（可选在按钮上方塞一块 content）。
 * 键盘弹出时整块跟着键盘上移：bottom = max(0, -keyboardHeight - safeBottom * keyboardProgress)。
 */
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native-unistyles';

import { Button } from '../../../components/Button';
import { MOTION_DURATION } from '../../../theme/motion';

/** 按钮上方那块内容的淡入时长（m1704 ONBOARDING_ELEMENT_FADE_DURATION） */
const ELEMENT_FADE_DURATION = MOTION_DURATION.base;

export type OnboardingFooterProps = {
  onPress?: () => void;
  text?: string;
  content?: ReactNode;
  visible?: boolean;
  disableInitialAnimation?: boolean;
  loading?: boolean;
  disabled?: boolean;
  buttonFocusable?: boolean | null;
  buttonOnPressIn?: () => void;
  buttonOnPressOut?: () => void;
};

export function OnboardingFooter({
  onPress,
  text,
  content,
  visible = true,
  disableInitialAnimation = false,
  loading = false,
  disabled = false,
  buttonFocusable,
  buttonOnPressIn,
  buttonOnPressOut,
}: OnboardingFooterProps) {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const { height: keyboardHeight, progress: keyboardProgress } = useReanimatedKeyboardAnimation();
  const [entered, setEntered] = useState(false);

  const contentVisible = disableInitialAnimation || entered;
  const focusable = buttonFocusable ?? false;

  useEffect(() => {
    if (disableInitialAnimation) return;
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, [disableInitialAnimation]);

  const containerStyle = useAnimatedStyle(() => ({
    bottom: Math.max(0, -keyboardHeight.get() - bottom * keyboardProgress.get()),
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]}>
      {content != null ? (
        <Animated.View
          style={[
            styles.content,
            {
              opacity: contentVisible && visible ? 1 : 0,
              transitionProperty: ['opacity'],
              transitionTimingFunction: 'ease-in-out',
              transitionDuration: ELEMENT_FADE_DURATION,
            },
          ]}
          pointerEvents={visible ? 'auto' : 'none'}
        >
          {content}
        </Animated.View>
      ) : null}
      {visible ? (
        <Button
          text={text ?? t('common.continue')}
          onPress={onPress}
          fullWidth
          size="extraLarge"
          loading={loading}
          disabled={disabled || loading}
          focusable={focusable}
          onPressIn={buttonOnPressIn}
          onPressOut={buttonOnPressOut}
        />
      ) : (
        <View style={styles.buttonPlaceholder} />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create((theme, rt) => ({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: theme.spacing.xl,
    paddingBottom: rt.insets.bottom + theme.spacing.md,
  },
  content: { marginBottom: theme.spacing.sm },
  buttonPlaceholder: { height: theme.size.xl },
}));
