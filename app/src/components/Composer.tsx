/**
 * 对话输入框（DESIGN.md 3.3，2026-12-23 由聊天、评论面板、帖子页评论、AI 面板、AI 页五套合并）。
 * - Composer：整个框。xl 圆角的灰底里一行 [左边控件][输入框][右边控件]，控件都是 40，贴着最后一行；上面可以放草稿图
 * - ComposerInput：只要输入框本身，给外壳有自己动画 / 排版的用（帖子页和评论面板的毛玻璃胶囊 post/PostComposer、AI 页的两行式）
 * - SendButton：40 的圆，有内容才是实心；回答中换成停止
 * - ComposerIconButton：框里的其他图标按钮（加图、麦克风）
 * 颜色都内联：CustomPressable 是动画组件，运行中换主题时样式表里的颜色不会跟着变。
 */
import type { ReactNode, Ref } from 'react';
import { View, type StyleProp, type TextInputInstance, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { typography } from '@quirk/tokens/tokens';
import { AppTextInput } from './AppTextInput';
import { CustomPressable } from './CustomPressable';
import { ArrowUpIcon } from './icons';

/** 框里的按钮，也是输入框一行时的高 */
export const COMPOSER_CONTROL = 40;
/** 约六行 */
const INPUT_MAX_HEIGHT = 140;

export type ComposerInputProps = Omit<TextInputProps, 'style' | 'multiline'> & {
  ref?: Ref<TextInputInstance>;
  style?: StyleProp<TextStyle>;
};

export function ComposerInput({ ref, style, ...rest }: ComposerInputProps) {
  const { theme } = useUnistyles();
  return (
    <AppTextInput
      ref={ref}
      {...rest}
      multiline
      placeholderTextColor={theme.colors.textTertiary}
      cursorColor={theme.colors.textPrimary}
      selectionColor={theme.colors.border}
      style={[styles.input, style]}
    />
  );
}

export function Composer({
  leading,
  trailing,
  above,
  onSheet = false,
  style,
  ...input
}: Omit<ComposerInputProps, 'style'> & {
  leading?: ReactNode;
  trailing?: ReactNode;
  /** 输入框上面：草稿图 */
  above?: ReactNode;
  /** 放在弹层里：底换成半透明灰 */
  onSheet?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useUnistyles();
  return (
    <View style={[styles.shell, { backgroundColor: onSheet ? theme.colors.surfaceControl : theme.colors.surfaceCard }, style]}>
      {above}
      <View style={styles.row}>
        {leading}
        <View style={[styles.field, leading ? null : styles.fieldStart]}>
          <ComposerInput {...input} />
        </View>
        {trailing}
      </View>
    </View>
  );
}

type ButtonProps = { Icon: ReactNode; onPress: () => void; accessibilityLabel: string; disabled?: boolean; testID?: string };

export function ComposerIconButton({ Icon, onPress, accessibilityLabel, disabled, testID }: ButtonProps) {
  return (
    <CustomPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={styles.button}
    >
      {Icon}
    </CustomPressable>
  );
}

export function SendButton({
  ready,
  stop = false,
  Icon = ArrowUpIcon,
  onPress,
  accessibilityLabel,
  testID,
}: {
  /** 有内容、能发 */
  ready: boolean;
  /** 回答中：画成停止，点了停 */
  stop?: boolean;
  /** 改消息时换成对勾 */
  Icon?: (props: { size: number; color: string }) => ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  testID?: string;
}) {
  const { theme } = useUnistyles();
  const on = ready || stop;
  return (
    <CustomPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !on }}
      disabled={!on}
      onPress={onPress}
      style={[styles.button, { backgroundColor: on ? theme.colors.actionPrimary : theme.colors.surfaceControl }]}
    >
      {stop ? (
        <View style={[styles.stop, { backgroundColor: theme.colors.onAction }]} />
      ) : (
        <Icon size={20} color={on ? theme.colors.onAction : theme.colors.textTertiary} />
      )}
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  shell: { borderRadius: theme.borderRadius.xl, padding: theme.spacing.xxs },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacing.xxs },
  field: { flex: 1, minWidth: 0 },
  // 左边没有控件时，文字离框边 16
  fieldStart: { paddingLeft: theme.spacing.xs },
  input: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    minHeight: COMPOSER_CONTROL,
    maxHeight: INPUT_MAX_HEIGHT,
    paddingHorizontal: theme.spacing.xxs,
    paddingVertical: (COMPOSER_CONTROL - typography.body.lineHeight) / 2,
    margin: 0,
    includeFontPadding: false,
    textAlignVertical: 'top',
  },
  button: {
    width: COMPOSER_CONTROL,
    height: COMPOSER_CONTROL,
    borderRadius: theme.borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stop: { width: 12, height: 12, borderRadius: 2 },
}));
