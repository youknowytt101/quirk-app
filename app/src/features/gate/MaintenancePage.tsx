/**
 * 对应m1088 MaintenancePage：全站维护时盖在 App 最上层（REPLICA P-04；开关 enable_maintenance || android_enable_maintenance_page，
 * 本版由自有后端的远程开关下发，Q-11）。
 * GateScreenLayout（page 'maintenance'）：标题 maintenance.title、副标题 maintenance.subtitle；
 * 下面一排两个圆形按钮（actions：row、居中、gap spacing.xs；actionButton：32×32、borderRadius.full、1px colors.border 边、居中），
 * Instagram（InstagramIcon size 16）/ X（XIcon size 12），图标颜色 colors.textPrimary，点了 Linking.openURL（失败忽略）。
 * 官方账号地址照参考版（记忆 brand-rename：官方 IG / X 仍是 参考版）。
 */
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { IconButton } from '../../components/IconButton';
import { GateScreenLayout } from '../../components/GateScreenLayout';
import { InstagramIcon, XIcon } from '../../components/icons/SvgIcons';
import { INSTAGRAM_URL, X_URL } from '@quirk/core/links';

function openUrl(url: string) {
  Linking.openURL(url).catch(() => undefined);
}

export function MaintenancePage() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  return (
    <GateScreenLayout page="maintenance" title={t('maintenance.title')} subtitle={t('maintenance.subtitle')}>
      <View style={styles.actions}>
        <IconButton
          variant="secondary"
          accessibilityLabel={t('maintenance.openInstagramA11y')}
          onPress={() => openUrl(INSTAGRAM_URL)}
          Icon={<InstagramIcon size={20} color={theme.colors.textPrimary} />}
        />
        <IconButton
          variant="secondary"
          accessibilityLabel={t('maintenance.openXA11y')}
          onPress={() => openUrl(X_URL)}
          Icon={<XIcon size={16} color={theme.colors.textPrimary} />}
        />
      </View>
    </GateScreenLayout>
  );
}

const styles = StyleSheet.create((theme) => ({
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
}));
