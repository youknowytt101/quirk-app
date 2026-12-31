/**
 * 占位页：路由已连通但页面还没实现。
 * 明确写出“未实现”，不冒充真实页面。
 */
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

export function PendingScreen({ route }: { route?: { name?: string } }) {
  const name = route?.name ?? '未知页面';
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{name}</Text>
      <Text style={styles.body}>此页面尚未实现（占位页）。</Text>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    backgroundColor: theme.colors.surfacePage,
    paddingHorizontal: theme.spacing.xl,
  },
  title: {
    ...theme.typography.headline1,
    color: theme.colors.textPrimary,
    textAlign: 'center',
  },
  body: {
    ...theme.typography.subtext1,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
}));
