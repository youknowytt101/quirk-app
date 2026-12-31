/**
 * 没内容 / 出错（DESIGN.md 3.8），全站只有这一种长相：标题 headline2 + 一句说明 + 最多一个按钮。
 * 由 m2320 FullScreenEmptyState 和各页自己写的十几处合并而来（2026-12-23）。
 * - 缺省撑满剩下的地方、内容居中；放在列表里（ListEmptyComponent、表头）传 inline，按内容高、上下留白
 * - 只有一句话时只传 description
 * - topInset：顶栏浮在内容上时让出的高度
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Button, type ButtonVariant } from './Button';

type Props = {
  title?: string;
  description?: string;
  /** 标题上面：图标、插图、加载标志 */
  icon?: ReactNode;
  action?: { text: string; onPress: () => void; variant?: ButtonVariant };
  inline?: boolean;
  topInset?: number;
  style?: StyleProp<ViewStyle>;
};

export function EmptyState({ title, description, icon, action, inline = false, topInset = 0, style }: Props) {
  return (
    <View style={[styles.root, inline ? styles.inline : styles.fill, topInset > 0 ? { paddingTop: topInset } : null, style]}>
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      {title ? (
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      ) : null}
      {description ? <Text style={styles.description}>{description}</Text> : null}
      {action ? <Button text={action.text} onPress={action.onPress} variant={action.variant} size="regular" fitContent style={styles.action} /> : null}
    </View>
  );
}

/** 加载失败：出错了 / 请重试 / 重试（文案取参考版 common.error、errors.pleaseTryAgain、common.retry） */
export function LoadErrorState({ onRetry, topInset, inline }: { onRetry: () => void; topInset?: number; inline?: boolean }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t('common.error')}
      description={t('errors.pleaseTryAgain')}
      action={{ text: t('common.retry'), onPress: onRetry }}
      topInset={topInset}
      inline={inline}
    />
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.xl },
  fill: { flex: 1 },
  inline: { paddingVertical: theme.spacing.xxxxl },
  icon: { alignItems: 'center', marginBottom: theme.spacing.xxs },
  title: { ...theme.typography.headline2, color: theme.colors.textPrimary, textAlign: 'center' },
  description: { ...theme.typography.subtext1, color: theme.colors.textTertiary, textAlign: 'center', maxWidth: 320 },
  action: { marginTop: theme.spacing.sm },
}));
