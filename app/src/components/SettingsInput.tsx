/**
 * 设置表单的带标签输入框（m2784 SettingsInput，里面是 m2182 Input）。
 * - section：marginTop spacing.lg
 * - fieldHeader：row、space-between、marginBottom xs、左右 xs；label typography.subtext2Medium、
 *   颜色 labelColor ?? colors.textTertiary；右边放 rightContent（marginRight xs）
 * - field：高 56、底 colors.surfaceSheet、圆角 md、左右 md、上下 xs、row、gap 2
 * - 多行（multiline，2026-12-20 开发者后台的简介）：不定高、最低 120，文字顶对齐、上下 sm
 * - 有 onPress 时整块可点，输入框 editable=false + pointerEvents none；
 *   没给 rightIcon、且 rightContent 不是 null 时右侧补 18 的 ChevronRightIcon（colors.textTertiary）
 * - Input（m2182）：文字 typography.bodyMedium、colors.textPrimary；左内距 4（m2182 只在自己的 leftIcon 存在时为 0，
 *   SettingsInput 的 leftIcon 放在 Input 外面，所以恒为 4），
 *   右内距有 rightIcon 时 0 否则 4；rightIcon 容器 marginLeft 12；
 *   密码框（secureTextEntry 且没有 rightIcon）右侧是显示 / 隐藏切换：padding xs、margin -xs、20 的眼睛图标
 */
import type { ReactNode, Ref } from 'react';
import { useState } from 'react';
import { Pressable, Text, View, type TextInputProps, type TextInputInstance } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { CustomPressable } from './CustomPressable';
import { ChevronRightIcon } from './icons/AppIcons';
import { EyeOffIcon, EyeOnIcon } from './icons/EyeIcons';
import { AppTextInput } from './AppTextInput';

export type SettingsInputProps = Omit<TextInputProps, 'style' | 'editable'> & {
  label: string;
  labelColor?: string;
  rightContent?: ReactNode;
  rightIcon?: ReactNode;
  leftIcon?: ReactNode;
  onPress?: () => void;
  inputRef?: Ref<TextInputInstance>;
  /** 只读（编辑资料页的用户 ID，注册后不能改，2026-12-13）：不可编辑，文字用次要色 */
  readOnly?: boolean;
};

export function SettingsInput({
  label,
  labelColor,
  rightContent,
  rightIcon,
  leftIcon,
  onPress,
  inputRef,
  secureTextEntry,
  readOnly,
  ...inputProps
}: SettingsInputProps) {
  const { theme } = useUnistyles();
  const [revealed, setRevealed] = useState(false);

  const pressable = onPress != null;
  // m2784：onPress && rightIcon === undefined && rightContent !== null 才补箭头；
  // 生日字段就是靠显式传 rightContent={null} 把箭头去掉的
  const resolvedRightIcon =
    rightIcon !== undefined ? rightIcon : pressable && rightContent !== null ? <ChevronRightIcon size={20} color={theme.colors.textTertiary} /> : null;
  const showPasswordToggle = secureTextEntry === true && resolvedRightIcon == null;

  const multiline = inputProps.multiline === true;
  const field = (
    <View style={[styles.field, multiline && styles.fieldMultiline]}>
      {leftIcon ? <View>{leftIcon}</View> : null}
      <View style={styles.inputContainer}>
        {/* 可点时由外层 View 挡住输入框的触摸：外层可点区域是手势库的 Pressable（CustomPressable），
            它在安卓做命中测试时不认 TextInput 自己的 pointerEvents，里面的 EditText 会把点按吃掉（密码 / 生日 / 国家点不动，2026-12-05 修） */}
        <View style={styles.inputWrapper} pointerEvents={pressable ? 'none' : 'auto'}>
          <AppTextInput
            ref={inputRef}
            {...inputProps}
            secureTextEntry={secureTextEntry === true && !revealed}
            placeholderTextColor={theme.colors.textTertiary}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!pressable && readOnly !== true}
            pointerEvents={pressable ? 'none' : 'auto'}
            cursorColor={theme.colors.textPrimary}
            selectionColor={theme.colors.border}
            accessibilityLabel={label}
            style={[
              styles.input,
              { paddingLeft: theme.spacing.xxs, paddingRight: resolvedRightIcon || showPasswordToggle ? 0 : 4 },
              multiline && styles.inputMultiline,
              readOnly === true && { color: theme.colors.textTertiary },
            ]}
          />
        </View>
        {resolvedRightIcon ? <View style={styles.rightIconContainer}>{resolvedRightIcon}</View> : null}
        {showPasswordToggle ? (
          <View style={styles.rightIconContainer}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
              onPress={() => setRevealed((v) => !v)}
              hitSlop={10}
              style={styles.passwordToggle}
            >
              {revealed ? <EyeOnIcon size={20} color={theme.colors.textPrimary} /> : <EyeOffIcon size={20} color={theme.colors.textPrimary} />}
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={styles.section}>
      <View style={styles.fieldHeader}>
        <Text style={[styles.label, labelColor ? { color: labelColor } : null]}>{label}</Text>
        {rightContent ? <View style={styles.rightContent}>{rightContent}</View> : null}
      </View>
      {pressable ? (
        <CustomPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
          {field}
        </CustomPressable>
      ) : (
        field
      )}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  section: {
    marginTop: theme.spacing.lg,
  },
  fieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
  },
  label: {
    ...theme.typography.subtext2Medium,
    color: theme.colors.textTertiary,
  },
  field: {
    backgroundColor: theme.colors.surfaceSheet,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxxs,
  },
  fieldMultiline: {
    height: undefined,
    minHeight: 120,
    alignItems: 'flex-start',
    paddingVertical: theme.spacing.sm,
  },
  inputMultiline: {
    textAlignVertical: 'top',
    minHeight: 104,
    alignSelf: 'stretch',
  },
  rightContent: {
    marginRight: theme.spacing.xs,
  },
  // m2182 Input
  inputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputWrapper: {
    flex: 1,
    justifyContent: 'center',
    position: 'relative',
  },
  input: {
    flex: 1,
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
  },
  rightIconContainer: {
    marginLeft: theme.spacing.sm,
  },
  passwordToggle: {
    padding: theme.spacing.xs,
    margin: -theme.spacing.xs,
  },
}));
