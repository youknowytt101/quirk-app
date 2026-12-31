/**
 * 对应m2273 AuthInput：登录表单用的圆角输入框。
 * 容器 minHeight size.xl、左右 spacing.lg、圆角 md、白底，放在暖白的 surfacePaper 页面上（2026-12-30 改回参考版的底色）；没有描边，聚焦也不投影（DESIGN.md 3.3；参考版有描边和投影）。
 * 本版 2026-12-30：给了 onPress 就是点一下弹选择的框（注册页的出生日期），样子一样、不能打字。
 * 本版 2026-12-13：prefix 在输入框里左侧放一段固定文字（注册页用户 ID 框的 `@`，让人一眼看出这是 @ 别人用的 ID）。
 */
import type { Ref } from 'react';
import { useState } from 'react';
import { Platform, Pressable, Text, View, type StyleProp, type TextInputProps, type ViewStyle, type TextInputInstance } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { EyeOffIcon, EyeOnIcon } from './icons/EyeIcons';
import { AppTextInput } from './AppTextInput';
import { CustomPressable } from './CustomPressable';

export type AuthInputProps = Omit<TextInputProps, 'style'> & {
  inputRef?: Ref<TextInputInstance>;
  containerStyle?: StyleProp<ViewStyle>;
  /** 输入框左侧固定显示的文字（不进 value） */
  prefix?: string;
  /** 点一下做什么（弹选择）；给了就不能打字 */
  onPress?: () => void;
};

export function AuthInput({ inputRef, containerStyle, prefix, secureTextEntry, onPress, ...rest }: AuthInputProps) {
  const { theme } = useUnistyles();
  const [revealed, setRevealed] = useState(false);

  if (onPress) {
    const { value, placeholder, testID } = rest;
    return (
      <CustomPressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={value ? `${placeholder}, ${value}` : placeholder}
        onPress={onPress}
        // 底色内联：CustomPressable 是动画组件，运行中换主题时样式表里的颜色不会跟着变
        style={[styles.container, styles.pressable, { backgroundColor: theme.colors.surfaceSheet }, containerStyle]}
      >
        <Text style={[styles.pressableText, value ? null : styles.placeholder]}>{value || placeholder}</Text>
      </CustomPressable>
    );
  }

  return (
    <View style={[styles.container, prefix != null && styles.withPrefix, containerStyle]}>
      {prefix != null ? <Text style={styles.prefix}>{prefix}</Text> : null}
      <AppTextInput
        ref={inputRef}
        {...rest}
        secureTextEntry={secureTextEntry === true && revealed === false}
        style={styles.input}
        placeholderTextColor={rest.placeholderTextColor ?? theme.colors.textTertiary}
        cursorColor={theme.colors.textPrimary}
        selectionColor={theme.colors.border}
      />
      {secureTextEntry === true ? (
        // m2182 Input：密码框右侧的显示/隐藏切换，hitSlop 10，图标 20px colors.textPrimary
        <Pressable
          onPress={() => setRevealed((value) => value === false)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.passwordToggle}
          accessibilityRole="button"
        >
          {revealed ? <EyeOnIcon size={20} color={theme.colors.textPrimary} /> : <EyeOffIcon size={20} color={theme.colors.textPrimary} />}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    alignSelf: 'stretch',
    minHeight: theme.size.xl,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceSheet,
  },
  passwordToggle: {
    position: 'absolute',
    right: theme.spacing.lg,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  withPrefix: { flexDirection: 'row', alignItems: 'center' },
  prefix: {
    ...theme.typography.body,
    color: theme.colors.textTertiary,
    marginRight: theme.spacing.xxxs,
    includeFontPadding: false,
  },
  pressable: { justifyContent: 'center' },
  // 安卓的输入框文字自带 4 的左边距，这里补上才和上面几栏对齐
  pressableText: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    includeFontPadding: false,
    paddingLeft: Platform.OS === 'android' ? theme.spacing.xxs : 0,
  },
  placeholder: { color: theme.colors.textTertiary },
  input: {
    flex: 1,
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    includeFontPadding: false,
  },
}));
