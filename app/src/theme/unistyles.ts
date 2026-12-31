import { StyleSheet } from 'react-native-unistyles';
import { applyPreferredAppearance, getPreferredAppearance, initAppearanceStalenessGuard } from '../state/preferences';
import { darkTheme, lightTheme } from '@quirk/tokens/theme';

// 参考版：深色模式跟随系统（adaptiveThemes），没有断点系统
const appThemes = { light: lightTheme, dark: darkTheme };

type AppThemes = typeof appThemes;

declare module 'react-native-unistyles' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- 声明合并，给 Unistyles 注册主题类型
  export interface UnistylesThemes extends AppThemes {}
}

StyleSheet.configure({
  themes: appThemes,
  settings: { adaptiveThemes: true },
});

// m618：configure 之后立刻按存下的外观偏好生效（light / dark 会关掉 adaptiveThemes），再装系统外观变化的守卫
applyPreferredAppearance(getPreferredAppearance());
initAppearanceStalenessGuard();
