/**
 * 侧边栏的积分卡，首页和 AI 页共用（2026-12-23 用户定，替代原来的 Quirk Pro 行；AI 页 2026-12-30 起也用它）：余额、进度条、当前套餐、「升级」。
 * 点卡片进我的积分，点「升级」直接进套餐页；已经是最高档就没有「升级」。只给登录用户，游客看到的是一行置灰的「积分」。
 */
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { useCreditStore } from '@quirk/data/state/creditStore';
import { CustomPressable } from '../../components/CustomPressable';
import { ChevronRightIcon } from '../../components/icons/AppIcons';
import { CreditBar } from './CreditBar';
import { formatCredits, PAID_TIER_NAMES } from './creditFormat';

export function DrawerCreditCard({ onOpen, onUpgrade }: { onOpen: () => void; onUpgrade: () => void }) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const account = useCreditStore((s) => s.account);
  return (
    <View style={styles.card}>
      {/* 两个按钮并排放，不套在一起：网页版按钮里不能再有按钮 */}
      <CustomPressable accessibilityRole="button" accessibilityLabel={t('credits.title')} testID="drawer.credits" onPress={onOpen} style={styles.open}>
        <View style={styles.row}>
          <Text style={styles.label}>{t('credits.label')}</Text>
          <View style={styles.balance}>
            {/* 没取到时留空，不写 0 */}
            <Text style={styles.number}>{account ? formatCredits(account.balance, i18n.language) : ''}</Text>
            <ChevronRightIcon size={16} color={theme.colors.textTertiary} />
          </View>
        </View>
        <CreditBar height={6} used={account ? account.total - account.balance : 0} total={account?.total ?? 0} />
      </CustomPressable>
      <View style={styles.row}>
        <Text style={styles.plan}>{!account ? '' : account.tier === 'FREE' ? t('credits.free') : PAID_TIER_NAMES[account.tier]}</Text>
        {account && account.tier !== 'MAX' ? (
          <CustomPressable accessibilityRole="button" testID="drawer.upgrade" hitSlop={12} onPress={onUpgrade}>
            <Text style={styles.upgrade}>{t('credits.upgrade')}</Text>
          </CustomPressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  card: {
    marginHorizontal: theme.spacing.md,
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.xs,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    // 侧边栏的底是 surfaceCard
    backgroundColor: theme.colors.surfaceCardInner,
  },
  open: { gap: theme.spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balance: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  label: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary },
  number: { ...theme.typography.headline2, color: theme.colors.textPrimary, fontVariant: ['tabular-nums'] },
  plan: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  upgrade: { ...theme.typography.subtext2Medium, color: theme.colors.textPrimary },
}));
