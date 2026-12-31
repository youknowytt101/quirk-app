/**
 * react-native-keyboard-controller 的 web 替身（metro.config.js 在 web 构建里把这个包换成本文件）。
 * 浏览器自己处理软键盘和输入框滚动，这里只保留本仓库用到的四个导出、行为退化成普通容器：
 * KeyboardProvider / KeyboardAvoidingView / KeyboardAwareScrollView / useReanimatedKeyboardAnimation。
 */
import type { ReactNode } from 'react';
import { ScrollView, View, type ScrollViewProps, type ViewProps } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

export function KeyboardProvider({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

type AvoidingProps = ViewProps & { behavior?: string; keyboardVerticalOffset?: number; enabled?: boolean; contentContainerStyle?: unknown };

export function KeyboardAvoidingView({
  behavior: _behavior,
  keyboardVerticalOffset: _offset,
  enabled: _enabled,
  contentContainerStyle: _content,
  ...rest
}: AvoidingProps) {
  return <View {...rest} />;
}

type AwareProps = ScrollViewProps & { bottomOffset?: number; extraKeyboardSpace?: number; disableScrollOnKeyboardHide?: boolean; enabled?: boolean };

export function KeyboardAwareScrollView({ bottomOffset: _b, extraKeyboardSpace: _e, disableScrollOnKeyboardHide: _d, enabled: _en, ...rest }: AwareProps) {
  return <ScrollView keyboardShouldPersistTaps="handled" {...rest} />;
}

export function useReanimatedKeyboardAnimation() {
  const height = useSharedValue(0);
  const progress = useSharedValue(0);
  return { height, progress };
}
