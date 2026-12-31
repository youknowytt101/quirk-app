/**
 * 升级套餐（本版新增，2026-12-23 用户定，docs/PAYWALL_PLAN.md 2.3；替代旧付费墙）。路由 Plans，网页版 /pro。
 * 顶部三格：Pro / Max / 加量包。
 * - Pro / Max：一张卡（每月积分、分割线、三条权益）→ 包月 / 包年 → 订阅按钮 → 续费说明。
 * - 加量包（单独买积分，免费版也能买）：一张卡（选中的积分数、三条说明）→ 六个包 → 购买按钮 → 「一次性购买，不会自动续费」。
 * - 积分数从服务端取（creditStore.account.plans）。
 * - 价格写在 packages/data/models/premium.ts。收款 2026-12-24 清掉了、等新方案：点订阅 / 购买只提示暂时无法购买。
 */
import { useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { useScreenFocusEffect } from '@quirk/core/screenFocus';
import { PACK_PRICES, PREMIUM_PLANS, type PaidTier, type PremiumPlanKey } from '@quirk/data/models/premium';
import { refreshCreditsOnFocus } from '@quirk/data/queries/creditQueries';
import { useCreditStore } from '@quirk/data/state/creditStore';
import { appAlert } from '../../components/AppAlert';
import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { Divider } from '../../components/Divider';
import { BoxIcon, CalendarClockIcon, CreditsIcon, CrownIcon, LayersIcon, LightbulbIcon, ZapIcon } from '../../components/icons';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SegmentedControl } from '../../components/SegmentedControl';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { formatCredits, monthlyCredits, PAID_TIER_NAMES } from '../credits/creditFormat';

type Props = { navigation: { goBack: () => void; popTo: (route: 'Credits') => void }; route?: { params?: { tab?: 'PACK' } } };

type Tab = PaidTier | 'PACK';
const PERKS = [
  { key: 'plans.deepThinking', Icon: LightbulbIcon },
  { key: 'plans.allModels', Icon: BoxIcon },
  { key: 'plans.badge', Icon: CrownIcon },
] as const;
const PACK_FACTS = [
  { key: 'plans.packInstant', Icon: ZapIcon },
  { key: 'plans.packOrder', Icon: LayersIcon },
  { key: 'plans.packExpiry', Icon: CalendarClockIcon },
] as const;

export function PlansScreen({ navigation, route }: Props) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  useHideDynamicBar();
  const lang = i18n.language;
  const account = useCreditStore((s) => s.account);
  const current = account?.tier ?? 'FREE';

  // 没选过时：已经是 Pro 的默认看 Max
  const [picked, setPicked] = useState<Tab | null>(route?.params?.tab ?? null);
  const tab: Tab = picked ?? (current === 'FREE' ? 'PRO' : 'MAX');
  const tier: PaidTier = tab === 'PACK' ? 'PRO' : tab;
  const offers = account?.packOffers ?? [];
  const [pickedPack, setPickedPack] = useState<string | null>(null);
  // 默认中间那个；六档时是第三个，在第一行
  const pack = offers.find((o) => o.productId === pickedPack) ?? offers[Math.floor((offers.length - 1) / 2)];
  const [period, setPeriod] = useState<PremiumPlanKey>('monthly');

  useScreenFocusEffect(refreshCreditsOnFocus);

  const amounts = account?.plans.find((p) => p.tier === tier);
  /** 现在这一档或更低的：不能在这里买 */
  const owned = current === 'MAX' || current === tier;
  const title = t('credits.upgradePlan');
  const buy = () => appAlert(title, t('settings.premiumUnavailable'));

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={title}
        onBack={navigation.goBack}
        actions={
          account ? (
            <CustomPressable
              accessibilityRole="button"
              accessibilityLabel={`${t('credits.title')} ${formatCredits(account.balance, lang)}`}
              testID="plans.balance"
              hitSlop={8}
              onPress={() => navigation.popTo('Credits')}
              style={styles.balance}
            >
              <CreditsIcon size={16} color={theme.colors.textPrimary} />
              <Text style={styles.balanceText}>{formatCredits(account.balance, lang)}</Text>
            </CustomPressable>
          ) : undefined
        }
      />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <SegmentedControl<Tab>
          value={tab}
          onChange={setPicked}
          options={[
            { value: 'PRO', label: PAID_TIER_NAMES.PRO },
            { value: 'MAX', label: PAID_TIER_NAMES.MAX },
            { value: 'PACK', label: t('plans.pack') },
          ]}
        />
        {tab === 'PACK' ? (
          <View style={styles.card}>
            <View style={styles.amount}>
              <Text style={styles.total} testID="plans.packCredits">
                {pack ? formatCredits(pack.credits, lang) : ' '}
              </Text>
              <Text style={styles.unit}>{t('credits.label')}</Text>
            </View>
            <Divider style={styles.divider} />
            <Perks items={PACK_FACTS} />
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.amount}>
              <Text style={styles.total} testID="plans.total">
                {amounts ? formatCredits(monthlyCredits(account, tier), lang) : ' '}
              </Text>
              <Text style={styles.unit}>{t('plans.perMonth')}</Text>
            </View>
            <Divider style={styles.divider} />
            <Perks items={PERKS} />
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + theme.spacing.md }]}>
        {tab === 'PACK' ? (
          <>
            <View style={[styles.periods, styles.packs]}>
              {offers.map((o) => {
                const selected = o.productId === pack?.productId;
                return (
                  <Choice
                    key={o.productId}
                    selected={selected}
                    testID={`plans.${o.productId}`}
                    name={formatCredits(o.credits, lang)}
                    price={PACK_PRICES[o.productId] ?? ''}
                    onPress={() => setPickedPack(o.productId)}
                    style={styles.pack}
                  />
                );
              })}
            </View>
            <Button
              fullWidth
              testID="plans.buyPack"
              text={t('plans.buyPack', { amount: formatCredits(pack?.credits ?? 0, lang) })}
              disabled={!pack}
              onPress={buy}
            />
            <View style={styles.terms}>
              <Text style={styles.renew}>{t('plans.packOnce')}</Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.periods}>
              {PREMIUM_PLANS.filter((p) => p.tier === tier).map((p) => (
                <Choice
                  key={p.key}
                  selected={period === p.key}
                  testID={`plans.${p.key}`}
                  name={t(p.key === 'annual' ? 'plans.annual' : 'plans.monthly')}
                  price={p.amount}
                  onPress={() => setPeriod(p.key)}
                />
              ))}
            </View>
            <Button fullWidth testID="plans.subscribe" text={t('plans.subscribe', { plan: PAID_TIER_NAMES[tier] })} disabled={owned} onPress={buy} />
            <View style={styles.terms}>
              <Text style={styles.renew}>{t('plans.autoRenew')}</Text>
            </View>
          </>
        )}
      </View>
    </View>
  );
}

/** 图标加一句话的几行 */
function Perks({ items }: { items: readonly { key: string; Icon: ComponentType<{ size: number; color: string }> }[] }) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  return items.map(({ key, Icon }) => (
    <View key={key} style={styles.perk}>
      <Icon size={20} color={theme.colors.textPrimary} />
      <Text style={styles.perkText}>{t(key)}</Text>
    </View>
  ));
}

/** 单选的小卡片：包月 / 包年、几个加量包 */
function Choice(props: { name: string; price: string; selected: boolean; testID: string; onPress: () => void; style?: ViewStyle }) {
  return (
    <CustomPressable
      accessibilityRole="radio"
      accessibilityState={{ selected: props.selected }}
      testID={props.testID}
      onPress={props.onPress}
      style={[styles.period, props.selected ? styles.periodPicked : null, props.style]}
    >
      <Text style={styles.periodName} numberOfLines={1}>
        {props.name}
      </Text>
      <Text style={styles.price} numberOfLines={1} adjustsFontSizeToFit>
        {props.price}
      </Text>
    </CustomPressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  screen: { flex: 1, backgroundColor: theme.colors.surfacePage },
  balance: { height: 40, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.iconGap },
  balanceText: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary, fontVariant: ['tabular-nums'] },
  content: { padding: theme.spacing.md, paddingTop: theme.spacing.xs, gap: theme.spacing.md },
  card: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.xs,
    borderRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.surfaceCard,
  },
  amount: { flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.xs },
  total: { ...theme.typography.title1, color: theme.colors.textPrimary, fontVariant: ['tabular-nums'] },
  unit: { ...theme.typography.body, color: theme.colors.textTertiary },
  divider: { marginTop: theme.spacing.lg, marginBottom: theme.spacing.xs },
  perk: { height: 48, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  perkText: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary, flexShrink: 1 },
  footer: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs },
  periods: { flexDirection: 'row', gap: theme.spacing.xs, marginBottom: theme.spacing.md },
  // 加量包两行三列
  packs: { flexWrap: 'wrap' },
  pack: { flexBasis: '30%' },
  period: {
    flex: 1,
    padding: theme.spacing.sm,
    gap: theme.spacing.xxs,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceCard,
    // 选中框 2；没选中时留着同样的宽度，切换不跳
    borderWidth: 2,
    borderColor: theme.colors.surfaceCard,
  },
  periodPicked: { borderColor: theme.colors.actionPrimary },
  periodName: { ...theme.typography.subtext2Medium, color: theme.colors.textPrimary },
  price: { ...theme.typography.headline2, color: theme.colors.textPrimary, fontVariant: ['tabular-nums'] },
  terms: { marginTop: theme.spacing.sm },
  renew: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
}));
