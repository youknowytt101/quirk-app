/**
 * 通讯录数据披露弹窗（m3435 ContactsDataDisclosureDialog），props { open, onOpenChange, onAgree }。
 *
 * 底部面板用全站的 SheetFrame（参考版自己用 Modal 拼）：Logo 32、标题、说明、「暂不」「同意」两个等宽按钮。
 */
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Button } from '../../components/Button';
import { Logo } from '../../components/icons/Logo';
import { SheetFrame } from '../../components/SheetMenu';

export type ContactsDataDisclosureDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAgree: () => void;
};

export function ContactsDataDisclosureDialog({ open, onOpenChange, onAgree }: ContactsDataDisclosureDialogProps) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const close = () => onOpenChange(false);
  return (
    <SheetFrame visible={open} onClose={close}>
      <View style={styles.sheet}>
        <Logo width={32} height={32} color={theme.colors.textPrimary} />
        <Text style={styles.title}>{t('contactsSync.dataDisclosure.title')}</Text>
        <Text style={styles.body}>{t('contactsSync.dataDisclosure.body')}</Text>
        <View style={styles.actions}>
          <Button variant="secondary" size="regular" style={styles.action} text={t('contactsSync.dataDisclosure.decline')} onPress={close} />
          <Button size="regular" style={styles.action} text={t('contactsSync.dataDisclosure.agree')} onPress={onAgree} />
        </View>
      </View>
    </SheetFrame>
  );
}

const styles = StyleSheet.create((theme) => ({
  sheet: { alignItems: 'center', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.lg, paddingBottom: theme.spacing.lg },
  title: { ...theme.typography.headline2, color: theme.colors.textPrimary, textAlign: 'center', marginTop: theme.spacing.xs },
  body: { ...theme.typography.body, color: theme.colors.textTertiary, textAlign: 'center' },
  actions: { flexDirection: 'row', alignSelf: 'stretch', gap: theme.spacing.sm, marginTop: theme.spacing.md },
  action: { flex: 1 },
}));
