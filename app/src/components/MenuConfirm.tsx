/**
 * 菜单弹层里的确认页（拉黑 / 删除 / 移出，2026-12-23 用户要求：不另弹一个，在弹层里换内容）：
 * 左上角返回回到上一页（代替取消按钮），中间头像（可选）+ 标题 + 说明，底部一个危险按钮。
 * 不是从菜单里点出来的确认用 appAlert。
 */
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import type { ImageSource } from '@quirk/data';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { GlassSheetPage } from './GlassSheetPage';

export type MenuConfirmContent = {
  person?: { id: string; avatar: ImageSource | null } | null;
  title: string;
  description?: string;
  actionLabel: string;
};

export function MenuConfirm({
  person,
  title,
  description,
  actionLabel,
  onBack,
  onConfirm,
}: MenuConfirmContent & {
  onBack: () => void;
  onConfirm: () => void;
}) {
  return (
    <GlassSheetPage onBack={onBack} testID="menu.confirm">
      <View style={styles.body}>
        {person ? <Avatar source={person.avatar} size="medium" seed={person.id} /> : null}
        <View style={styles.texts}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {description ? <Text style={styles.description}>{description}</Text> : null}
        </View>
      </View>
      <Button testID="menu.confirm.action" variant="destructive" size="large" fullWidth text={actionLabel} onPress={onConfirm} />
    </GlassSheetPage>
  );
}

const styles = StyleSheet.create((theme) => ({
  body: { alignItems: 'center', gap: theme.spacing.md, paddingBottom: theme.spacing.xl },
  texts: { alignItems: 'center', gap: theme.spacing.xxs },
  title: { ...theme.typography.headline2, color: theme.colors.textPrimary, textAlign: 'center' },
  description: { ...theme.typography.body, color: theme.colors.textTertiary, textAlign: 'center' },
}));
