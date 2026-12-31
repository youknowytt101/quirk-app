/**
 * 对应m2249 SafeAreaView：把安全区按 mode（padding/margin）加到指定 edges 上，
 * 底色固定 colors.surfacePage。
 */
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUnistyles } from 'react-native-unistyles';

export type SafeAreaEdge = 'top' | 'bottom' | 'left' | 'right';

const ALL_EDGES: SafeAreaEdge[] = ['top', 'bottom', 'left', 'right'];

export type SafeAreaViewProps = Omit<ViewProps, 'style'> & {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  mode?: 'padding' | 'margin';
  edges?: SafeAreaEdge[];
};

export function SafeAreaView({ children, style, mode = 'padding', edges = ALL_EDGES, ...rest }: SafeAreaViewProps) {
  const insets = useSafeAreaInsets();
  const { theme } = useUnistyles();

  const insetStyle: Record<string, number> = {};
  edges.forEach((edge) => {
    insetStyle[`${mode}${edge.charAt(0).toUpperCase()}${edge.slice(1)}`] = insets[edge];
  });

  return (
    <View style={[{ flex: 1, backgroundColor: theme.colors.surfacePage }, insetStyle, style]} {...rest}>
      {children}
    </View>
  );
}
