/**
 * 对应m1325 ThemeLottieView：Lottie 动画按主题着色，
 * colorFilters = [{ keypath: '**.Fill 1', color: theme.colors.textPrimary }]。
 */
import LottieView, { type LottieViewProps } from 'lottie-react-native';
import type { Ref } from 'react';
import { useUnistyles } from 'react-native-unistyles';

export type ThemeLottieViewProps = LottieViewProps & { ref?: Ref<LottieView> };

export function ThemeLottieView({ ref, colorFilters, ...rest }: ThemeLottieViewProps) {
  const { theme } = useUnistyles();
  return <LottieView ref={ref} {...rest} colorFilters={colorFilters ?? [{ keypath: '**.Fill 1', color: theme.colors.textPrimary }]} />;
}
