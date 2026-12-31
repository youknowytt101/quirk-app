/**
 * 应用内提示框（本版，2026-11-27 用户要求替换系统 Alert.alert，弹窗统一成应用自己的样式）。
 * - 调用接口对齐 Alert.alert：appAlert(title, message?, buttons?)；按钮 style 'cancel' / 'destructive' / 默认
 * - 外观同 ClusterDeleteDialog（components/Dialog）：标题 largePlus surfaceInverted 居中，说明 regular tertiary 居中
 * - 按钮：cancel → secondary，destructive → destructive（elevated 底 alert 字），默认 → primary；
 *   两个以内横排各 flex 1（cancel 在左），三个及以上竖排（cancel 在最下）；不传按钮时只有一个 OK
 * - 点遮罩 / 返回键关闭，等同点 cancel 按钮（有的话）
 * - AppAlertHost 挂在 App 根部（AppToast 旁边）；后一次调用直接替换当前内容
 */
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { createStore } from '@quirk/core/createStore';
import { Button, type ButtonVariant } from './Button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './Dialog';

export type AppAlertButton = {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
};

type AppAlertPayload = { id: number; title: string; message?: string; buttons?: AppAlertButton[] };

const useAppAlertStore = createStore<{ alert: AppAlertPayload | null; open: boolean }>(() => ({ alert: null, open: false }));

let nextId = 1;

export function appAlert(title: string, message?: string, buttons?: AppAlertButton[]) {
  useAppAlertStore.setState({ alert: { id: nextId++, title, message, buttons }, open: true });
}

const VARIANT: Record<NonNullable<AppAlertButton['style']>, ButtonVariant> = {
  default: 'primary',
  cancel: 'secondary',
  destructive: 'destructive',
};

export function AppAlertHost() {
  const { t } = useTranslation();
  const alert = useAppAlertStore((s) => s.alert);
  const open = useAppAlertStore((s) => s.open);

  const buttons: AppAlertButton[] = alert?.buttons?.length ? alert.buttons : [{ text: t('common.ok') }];
  const cancel = buttons.find((b) => b.style === 'cancel');
  const others = buttons.filter((b) => b !== cancel);
  const stacked = buttons.length > 2;
  // 横排：cancel 在左；竖排：cancel 在最下
  const ordered = cancel ? (stacked ? [...others, cancel] : [cancel, ...others]) : others;

  const close = () => useAppAlertStore.setState({ open: false });
  const press = (button: AppAlertButton | undefined) => {
    const current = useAppAlertStore.getState().alert?.id;
    close();
    button?.onPress?.();
    // onPress 里又弹了新提示时保持打开
    if (useAppAlertStore.getState().alert?.id !== current) useAppAlertStore.setState({ open: true });
  };

  return (
    <Dialog open={open && alert != null} onOpenChange={(next) => (next ? undefined : press(cancel))}>
      {alert ? (
        <>
          <DialogHeader style={styles.header}>
            <DialogTitle style={styles.title}>{alert.title}</DialogTitle>
            {alert.message ? <DialogDescription style={styles.description}>{alert.message}</DialogDescription> : null}
          </DialogHeader>
          {stacked ? (
            <View style={styles.stack}>
              {ordered.map((b, i) => (
                <Button key={i} text={b.text} fullWidth variant={VARIANT[b.style ?? 'default']} onPress={() => press(b)} />
              ))}
            </View>
          ) : (
            <DialogFooter>
              {ordered.map((b, i) => (
                <Button key={i} text={b.text} variant={VARIANT[b.style ?? 'default']} style={styles.rowButton} onPress={() => press(b)} />
              ))}
            </DialogFooter>
          )}
        </>
      ) : null}
    </Dialog>
  );
}

const styles = StyleSheet.create((theme) => ({
  header: {
    alignItems: 'center',
  },
  title: {
    ...theme.typography.headline2,
    color: theme.colors.textPrimary,
    textAlign: 'center',
  },
  description: {
    ...theme.typography.body,
    textAlign: 'center',
    color: theme.colors.textTertiary,
  },
  rowButton: {
    flex: 1,
  },
  stack: {
    marginTop: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
}));
