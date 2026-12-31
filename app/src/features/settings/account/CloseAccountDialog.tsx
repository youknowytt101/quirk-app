/**
 * 账户页底部的「Close account」入口 + 确认对话框（m2777 CloseAccountDialog 的位置）。
 * - 入口 closeAccountButton：圆角 xl 24、1px colors.border 描边、padding lg 20、row、space-between、
 *   宽 100%；标题 typography.subtext1Medium surfaceInverted，说明 typography.subtext2 tertiary；
 *   右边 20 的 ChevronRightIcon（colors.textTertiary）
 * - 对话框：标题 largePlus、居中、colors.danger；说明 regular、居中、tertiary；
 *   底部 Cancel（secondary）/ Confirm（primary）两个按钮各 flex 1，请求中两个都禁用、Confirm 转圈
 * - 本版（2026-12-06）：参考版这里是「发确认邮件 → Check Your Email」，本版没有邮件服务，改成对话框里输密码、
 *   确认后当场删号。密码没填时 Confirm 禁用；密码不对在输入框下面显示红字；尝试太多次 / 其他失败弹 toast。
 *   删成功：服务端已吊销全部会话，这里清注册草稿、弹 toast、清本地登录态回到登录页（不再调 logout，令牌已失效）
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Button } from '../../../components/Button';
import { CustomPressable } from '../../../components/CustomPressable';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/Dialog';
import { ChevronRightIcon } from '../../../components/icons/AppIcons';
import { useSessionStore } from '@quirk/data/state/session';
import { useToastStore } from '../../../state/toastStore';
import { SettingsInput } from '../../../components/SettingsInput';
import { useDeleteOwnProfile } from '@quirk/data/queries/useDeleteOwnProfile';

export function CloseAccountDialog() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [wrongPassword, setWrongPassword] = useState(false);
  const { deleting, deleteOwnProfile: deleteAccount } = useDeleteOwnProfile();

  const onOpenChange = (next: boolean) => {
    if (deleting) return;
    setOpen(next);
    if (!next) {
      setPassword('');
      setWrongPassword(false);
    }
  };

  const onChangePassword = (value: string) => {
    setPassword(value);
    setWrongPassword(false);
  };

  const onConfirm = async () => {
    const result = await deleteAccount(password);
    if (result.ok) {
      setOpen(false);
      useToastStore.getState().showSuccess({ text: t('settings.closeAccountDone') });
      useSessionStore.getState().signOut();
      return;
    }
    if (result.reason === 'wrongPassword') {
      setWrongPassword(true);
      return;
    }
    useToastStore.getState().showError({ text: t(result.reason === 'rateLimited' ? 'settings.closeAccountTooManyAttempts' : 'errors.pleaseTryAgain') });
  };

  return (
    <>
      <CustomPressable
        accessibilityRole="button"
        accessibilityLabel={t('settings.closeAccount')}
        style={styles.closeAccountButton}
        onPress={() => setOpen(true)}
      >
        <View>
          <Text style={styles.closeAccountButtonTitle}>{t('settings.closeAccount')}</Text>
          <Text style={styles.closeAccountButtonDescription}>{t('settings.closeAccountDescription')}</Text>
        </View>
        <ChevronRightIcon color={theme.colors.textTertiary} size={20} />
      </CustomPressable>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogHeader>
          <DialogTitle style={styles.title}>{t('settings.closeAccount')}</DialogTitle>
          <DialogDescription style={styles.description}>{t('settings.closeAccountConfirmDescription')}</DialogDescription>
        </DialogHeader>
        <View style={styles.passwordSection}>
          <SettingsInput
            label={t('settings.currentPassword')}
            value={password}
            onChangeText={onChangePassword}
            secureTextEntry
            autoFocus
            textContentType="password"
            autoComplete="current-password"
            onSubmitEditing={() => {
              if (password.length > 0 && !deleting) void onConfirm();
            }}
          />
          {wrongPassword ? (
            <Text style={styles.errorText} accessibilityRole="alert">
              {t('settings.closeAccountWrongPassword')}
            </Text>
          ) : null}
        </View>
        <DialogFooter>
          <Button text={t('common.cancel')} variant="secondary" style={styles.footerButton} disabled={deleting} onPress={() => onOpenChange(false)} />
          <Button
            text={t('settings.confirm')}
            variant="destructive"
            style={styles.footerButton}
            onPress={onConfirm}
            loading={deleting}
            disabled={deleting || password.length === 0}
          />
        </DialogFooter>
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  title: {
    ...theme.typography.headline2,
    textAlign: 'center',
    color: theme.colors.danger,
  },
  description: {
    ...theme.typography.body,
    textAlign: 'center',
    color: theme.colors.textTertiary,
  },
  passwordSection: {
    marginBottom: theme.spacing.md,
  },
  errorText: {
    ...theme.typography.subtext2,
    color: theme.colors.danger,
    marginTop: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
  },
  closeAccountButton: {
    borderRadius: theme.borderRadius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  closeAccountButtonTitle: {
    color: theme.colors.textPrimary,
    ...theme.typography.subtext1Medium,
  },
  closeAccountButtonDescription: {
    color: theme.colors.textTertiary,
    ...theme.typography.subtext2,
  },
  footerButton: {
    flex: 1,
  },
}));
