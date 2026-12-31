/**
 * NavigationContainer 的主题跟应用当前主题走（本版 2026-12-11）。
 *
 * 之前没传主题，React Navigation 用默认浅色主题：页面底色（native-stack contentStyle 缺省值）是浅灰 rgb(242,242,242)，
 * 深色主题下转场半透明的那几帧会泛白（见 theme/rootBackground.ts）。明暗跟应用主题，不跟系统（同 theme/statusBar.ts）。
 */
import { DarkTheme, DefaultTheme, type Theme } from '@react-navigation/native';
import { useMemo } from 'react';
import { useUnistyles } from 'react-native-unistyles';

export function useNavigationTheme(): Theme {
  const { theme, rt } = useUnistyles();
  const dark = rt.themeName === 'dark';
  const background = theme.colors.surfacePage;
  return useMemo(() => {
    const base = dark ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background, card: background } };
  }, [dark, background]);
}
