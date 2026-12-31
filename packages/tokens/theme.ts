/** 把 tokens.ts 的数值组装成浅色 / 深色两套主题。这里不写数值。 */
import { borderRadius, colors, shadows, size, spacing, typography, type ThemeColors } from './tokens';

export type AppTheme = {
  colors: ThemeColors;
  spacing: typeof spacing;
  borderRadius: typeof borderRadius;
  shadows: typeof shadows;
  size: typeof size;
  typography: typeof typography;
  isDark: boolean;
};

const shared = { spacing, borderRadius, shadows, size, typography };

export const lightTheme: AppTheme = { ...shared, colors: colors.light, isDark: false };
export const darkTheme: AppTheme = { ...shared, colors: colors.dark, isDark: true };
