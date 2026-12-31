/** 开发者后台各页共用的容器样式。分组列表和行用 components/SettingsGroup（同设置页）；表单字段用 SettingsInput，单选用 SettingsInput 点开 SettingsSheet。 */
import { StyleSheet } from 'react-native-unistyles';

export const devStyles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfaceGroupedPage,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.md,
  },
  flex: { flex: 1 },
  content: { paddingBottom: theme.spacing.xxxxl },
  center: { paddingTop: theme.spacing.xl, alignItems: 'center' },
  intro: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
    marginTop: theme.spacing.sm,
    marginHorizontal: theme.spacing.md,
  },
}));
