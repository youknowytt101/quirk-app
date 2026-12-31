/**
 * 对应m2276 OnboardingTitle：标题 + 绝对定位在下方的副标题（高度固定 40，不撑开布局）。
 */
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

export type SubtitleColor = 'default' | 'alert' | 'success';

export type OnboardingTitleProps = {
  title: string;
  subtitle?: string | null;
  subtitleColor?: SubtitleColor;
};

export function OnboardingTitle({ title, subtitle, subtitleColor = 'default' }: OnboardingTitleProps) {
  const hasSubtitle = subtitle != null;
  return (
    <View style={styles.container}>
      <View style={[styles.content, hasSubtitle ? styles.contentWithSubtitle : null]}>
        <Text style={styles.title}>{title}</Text>
        {hasSubtitle ? (
          <View style={styles.subtitleContainer}>
            <Text numberOfLines={2} style={styles.subtitle(subtitleColor)}>
              {subtitle}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { width: '100%', alignItems: 'center', paddingTop: theme.spacing.xl },
  content: { position: 'relative', width: '100%', maxWidth: 360 },
  contentWithSubtitle: { paddingBottom: theme.spacing.xxs + 40 },
  title: {
    ...theme.typography.headline1,
    color: theme.colors.textPrimary,
    textAlign: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  subtitleContainer: {
    position: 'absolute',
    left: theme.spacing.lg,
    right: theme.spacing.lg,
    bottom: 0,
    height: 40,
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  subtitle: (color: SubtitleColor) => ({
    ...theme.typography.body,
    color: color === 'alert' ? theme.colors.danger : color === 'success' ? theme.colors.success : theme.colors.textTertiary,
    textAlign: 'center',
  }),
}));
