/**
 * 积分用完的弹层（2026-12-23 用户定，docs/PAYWALL_PLAN.md 2.3）：两行对比，等到哪天恢复多少、现在升级马上到账多少。
 * 只给登录用户；游客用完弹登录。openCreditsEmpty() 在哪都能调，弹层挂在 App 根部。
 * 按钮是升级套餐、购买加量包；已经是最高档的只有加量包，不出升级那一行。
 */
import { createStore } from '@quirk/core/createStore';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { PREMIUM_PLANS } from '@quirk/data/models/premium';
import { refreshCredits } from '@quirk/data/queries/creditQueries';
import { useCreditStore } from '@quirk/data/state/creditStore';
import { afterSheetsDismissed } from '../../components/AppSheet';
import { Button } from '../../components/Button';
import { Divider } from '../../components/Divider';
import { SheetFrame } from '../../components/SheetMenu';
import { openPacks, openPlans } from '../shared/pro/proGate';
import { formatCredits, formatDay, monthlyCredits, PAID_TIER_NAMES } from './creditFormat';

const useCreditsEmptyStore = createStore<{ open: boolean }>(() => ({ open: false }));
const close = () => useCreditsEmptyStore.setState({ open: false });
const leaveTo = (go: () => void) => () => {
  close();
  afterSheetsDismissed(go);
};

export function openCreditsEmpty() {
  void refreshCredits();
  // 可能是从另一个弹层里触发的：等它收完再开
  afterSheetsDismissed(() => useCreditsEmptyStore.setState({ open: true }));
}

export function CreditsEmptySheetHost() {
  const { t, i18n } = useTranslation();
  const open = useCreditsEmptyStore((s) => s.open);
  const account = useCreditStore((s) => s.account);
  const lang = i18n.language;
  const next = !account || account.tier === 'MAX' ? null : account.tier === 'PRO' ? ('MAX' as const) : ('PRO' as const);
  const count = (n: number) => formatCredits(n, lang);
  return (
    <SheetFrame visible={open} onClose={close} title={t('credits.emptyTitle')}>
      <View style={styles.sheet}>
        {account ? (
          <View style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.wait}>{t('credits.waitUntil', { date: formatDay(new Date(account.periodEnd), lang) })}</Text>
              <Text style={styles.wait}>{t('credits.refill', { amount: count(monthlyCredits(account, account.tier)) })}</Text>
            </View>
            {next ? (
              <>
                <Divider />
                <View style={styles.row}>
                  <Text style={styles.offer}>
                    {t('credits.upgradeTo', { plan: PAID_TIER_NAMES[next] })} · {PREMIUM_PLANS.find((p) => p.tier === next && p.key === 'monthly')!.amount}
                  </Text>
                  <Text style={styles.gain}>{t('credits.instantly', { amount: count(monthlyCredits(account, next)) })}</Text>
                </View>
              </>
            ) : null}
          </View>
        ) : null}
        <View style={styles.buttons}>
          {account && !next ? null : <Button fullWidth text={t('credits.upgradePlan')} testID="creditsEmpty.upgrade" onPress={leaveTo(openPlans)} />}
          <Button
            fullWidth
            variant={account && !next ? 'primary' : 'secondary'}
            text={t('credits.buyPack')}
            testID="creditsEmpty.buyPack"
            onPress={leaveTo(openPacks)}
          />
        </View>
      </View>
    </SheetFrame>
  );
}

const styles = StyleSheet.create((theme) => ({
  sheet: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: theme.spacing.md, gap: theme.spacing.md },
  card: { paddingHorizontal: theme.spacing.md, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surfaceSheetCard },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm },
  wait: { ...theme.typography.body, color: theme.colors.textSecondary, flexShrink: 1 },
  offer: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary, flexShrink: 1 },
  gain: { ...theme.typography.bodyBold, color: theme.colors.textPrimary, flexShrink: 1, fontVariant: ['tabular-nums'] },
  buttons: { gap: theme.spacing.xs },
}));
