/**
 * 我的积分（本版新增，2026-12-23 用户定，docs/PAYWALL_PLAN.md 2.3）。路由 Credits，从侧边栏积分卡、AI 侧边栏、套餐页右上角、设置页右上的积分卡片进（2026-12-24 用户定）。
 * 从上到下三张卡：
 * - 可用积分：照银行卡的比例，右上角一块芯片（CardChip，2026-12-24 用户要求）。总数和它值多少钱（按买入价）；套餐 / 加量包一行两列，数字在上、名称在下（2026-12-24 用户定，去掉赠送和奖励）；单色进度条（用多少涨多少）；已用 / 可用、哪天重置。
 *   有加量包时点那一格，看每个剩多少、哪天到期
 * - 绑定 UNII 账号：一行（2026-12-24 用户定）；账号绑定还没做，点了提示即将上线
 * - 积分明细：收入和支出都有，能分开看；每行写用在哪，能点回那个对话 / 帖子 / 对方主页（2026-12-24 全应用通用），到底翻页
 * 底部固定「升级套餐」，已经是最高档时换成「购买加量包」。回到这一页就重拉（在别处聊过、买过套餐）。
 */
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { useScreenFocusEffect } from '@quirk/core/screenFocus';
import type { CreditAccount, CreditEntry } from '@quirk/data/models/credits';
import { refreshCredits, useCreditHistory, type CreditFlow } from '@quirk/data/queries/creditQueries';
import { openAssistantConversation } from '@quirk/data/state/assistantStore';
import { useCreditStore } from '@quirk/data/state/creditStore';
import { Button } from '../../components/Button';
import { CustomPressable } from '../../components/CustomPressable';
import { EmptyState } from '../../components/EmptyState';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Segments } from '../../components/Segments';
import { SheetFrame } from '../../components/SheetMenu';
import { Skeleton } from '../../components/Skeleton';
import { ChevronRightIcon } from '../../components/icons/AppIcons';
import { QuirkMark } from '../../components/icons/QuirkMark';
import { elementViewerRouteParams, openElementViewer } from '../../navigation/openElementViewer';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { useToastStore } from '../../state/toastStore';
import { CardChip } from './CardChip';
import { CreditBar } from './CreditBar';
import { formatCredits, formatCreditsValue, formatDay, formatDelta, formatExpiry, formatMoment } from './creditFormat';

type Props = { navigation: { goBack: () => void; navigate: (route: 'Plans' | 'Explore' | 'MainTabs', params?: object) => void } };

const KIND_LABELS: Record<CreditEntry['kind'], string> = {
  CHAT: 'credits.kind.chat',
  ANALYSIS: 'credits.kind.analysis',
  IMAGE: 'credits.kind.image',
  TIP_OUT: 'credits.kind.tipOut',
  TIP_IN: 'credits.kind.tipIn',
  TRANSFER_OUT: 'credits.kind.transferOut',
  TRANSFER_IN: 'credits.kind.transferIn',
  PLAN: 'credits.kind.plan',
  ADMIN: 'credits.pack',
  PACK: 'credits.pack',
  RETURN: 'credits.kind.return',
  REFUND: 'credits.kind.refund',
  DEDUCT: 'credits.kind.deduct',
  EXPIRE: 'credits.kind.expire',
};
type Flow = 'ALL' | CreditFlow;

export function CreditsScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  useHideDynamicBar();
  const account = useCreditStore((s) => s.account);
  const failed = useCreditStore((s) => s.failed);
  const { width } = useWindowDimensions();
  const cardHeight = Math.round((width - theme.spacing.md * 2) / BANK_CARD_RATIO);
  const [flow, setFlow] = useState<Flow>('ALL');
  const history = useCreditHistory(flow === 'ALL' ? null : flow);
  const { refresh } = history;

  // 必须是稳定的函数：每次渲染都换的话，聚焦重拉会一直循环请求。换了收入 / 支出时 refresh 变了，正好重拉一次
  const reload = useCallback(() => {
    void refreshCredits();
    void refresh();
  }, [refresh]);
  useScreenFocusEffect(reload);

  /** 明细点开：AI 对话 / 对方主页 / 帖子 */
  const opener = (e: CreditEntry): (() => void) | undefined => {
    const { conversationId, userId, elementId } = e;
    if (conversationId)
      return () => {
        void openAssistantConversation(conversationId, 'ask');
        navigation.navigate('MainTabs', { screen: 'Assistant' });
      };
    if (userId) return () => navigation.navigate('Explore', { screen: 'Profile', params: { userId } });
    if (elementId)
      return () =>
        openElementViewer({ id: elementId }, (params) =>
          navigation.navigate('Explore', { screen: 'ElementsViewer', params: elementViewerRouteParams(params) }),
        );
    return undefined;
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('credits.title')} onBack={navigation.goBack} />
      {account == null && failed ? (
        <EmptyState title={t('errors.pleaseTryAgain')} action={{ text: t('common.retry'), onPress: reload }} />
      ) : (
        <FlatList
          data={history.items ?? []}
          keyExtractor={(e) => e.id}
          renderItem={({ item }) => (
            <View style={styles.cardMiddle}>
              <Entry entry={item} onPress={opener(item)} />
            </View>
          )}
          onEndReached={() => void history.loadMore()}
          onEndReachedThreshold={0.5}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
          ListHeaderComponent={
            <View style={styles.header}>
              {account ? <BalanceCard account={account} minHeight={cardHeight} /> : <Skeleton height={cardHeight} borderRadius={theme.borderRadius.lg} />}
              <UniiCard />
              {/* 明细是一张卡：标题是卡顶，每一行接着画同一个底色，列表尾是卡底 */}
              <View style={styles.cardTop}>
                <Text accessibilityRole="header" style={styles.cardTitle}>
                  {t('credits.history')}
                </Text>
                <Segments
                  value={flow}
                  options={[
                    { value: 'ALL', label: t('credits.all') },
                    { value: 'IN', label: t('credits.in') },
                    { value: 'OUT', label: t('credits.out') },
                  ]}
                  onChange={setFlow}
                  testIDPrefix="credits.flow"
                />
              </View>
            </View>
          }
          ListFooterComponent={<View style={styles.cardBottom} />}
        />
      )}
      <View style={[styles.footer, { paddingBottom: insets.bottom + theme.spacing.md }]}>
        {account?.tier === 'MAX' ? (
          <Button fullWidth text={t('credits.buyPack')} testID="credits.buyPack" onPress={() => navigation.navigate('Plans', { tab: 'PACK' })} />
        ) : (
          <Button fullWidth text={t('credits.upgradePlan')} testID="credits.upgrade" onPress={() => navigation.navigate('Plans')} />
        )}
      </View>
    </View>
  );
}

/** minHeight 不是定高：系统字号调大时跟着内容长高，不裁字 */
function BalanceCard({ account, minHeight }: { account: CreditAccount; minHeight: number }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const lang = i18n.language;
  const count = (n: number) => formatCredits(n, lang);
  const day = (at: string) => formatDay(new Date(at), lang);
  const { balance, total, base, pack, packs } = account;
  return (
    <View style={[styles.card, styles.bankCard, { minHeight }]}>
      <View style={styles.cardHead}>
        <View style={styles.cardHeadText}>
          <Text style={styles.cardTitle}>{t('credits.available')}</Text>
          <Text style={styles.balance} numberOfLines={1} adjustsFontSizeToFit testID="credits.balance">
            {count(balance)}
          </Text>
          <Text style={styles.value} testID="credits.value">
            {formatCreditsValue(balance, lang)}
          </Text>
        </View>
        <CardChip />
      </View>
      <View style={styles.kinds}>
        <Kind label={t('credits.base')} value={count(base.remaining)} />
        <Kind label={t('credits.pack')} value={count(pack.remaining)} onPress={packs.length > 0 ? () => setOpen(true) : undefined} />
      </View>
      <View>
        <CreditBar used={total - balance} total={total} />
        <View style={styles.legend}>
          <View style={styles.dot} />
          <Text style={styles.note}>{t('credits.used', { amount: count(total - balance) })}</Text>
          <View style={[styles.dot, styles.dotLeft]} />
          <Text style={styles.note}>{t('credits.left', { amount: count(balance) })}</Text>
          <Text style={[styles.note, styles.resets]} numberOfLines={1}>
            {t('credits.resets', { date: day(account.periodEnd) })}
          </Text>
        </View>
      </View>
      <SheetFrame visible={open} onClose={() => setOpen(false)} title={t('credits.pack')}>
        <View style={styles.sheet}>
          {packs.map((r) => (
            <View key={r.id} style={styles.entry}>
              <View style={styles.entryText}>
                <Text style={styles.entryTitle}>{t(r.source === 'GIFT' ? 'credits.received' : 'credits.pack')}</Text>
                <Text style={styles.note}>{t('credits.expires', { date: formatExpiry(new Date(r.expiresAt), lang) })}</Text>
              </View>
              <Text style={styles.amount}>{count(r.remaining)}</Text>
            </View>
          ))}
        </View>
      </SheetFrame>
    </View>
  );
}

/** 数字在上、名称在下，两列排 */
function Kind({ label, value, onPress }: { label: string; value: string; onPress?: () => void }) {
  const { theme } = useUnistyles();
  const content = (
    <>
      <Text style={styles.kindValue}>{value}</Text>
      <View style={styles.kindName}>
        <Text style={styles.kindLabel} numberOfLines={1}>
          {label}
        </Text>
        {onPress ? <ChevronRightIcon size={16} color={theme.colors.textTertiary} /> : null}
      </View>
    </>
  );
  if (!onPress) return <View style={styles.kind}>{content}</View>;
  return (
    <CustomPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.kind}>
      {content}
    </CustomPressable>
  );
}

function UniiCard() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const title = t('credits.bindTitle');
  return (
    <CustomPressable
      accessibilityRole="button"
      accessibilityLabel={title}
      testID="credits.bindUnii"
      onPress={() => useToastStore.getState().showInfo({ text: t('explore.comingSoon', { name: title }) })}
      style={[styles.card, styles.bindRow]}
    >
      <View style={styles.appTile}>
        <QuirkMark size={20} color={theme.colors.textPrimary} />
      </View>
      <Text style={[styles.entryTitle, styles.bindTitle]} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.bindAction}>{t('credits.bindAction')}</Text>
      <ChevronRightIcon size={16} color={theme.colors.textTertiary} />
    </CustomPressable>
  );
}

function Entry({ entry, onPress }: { entry: CreditEntry; onPress?: () => void }) {
  const { t, i18n } = useTranslation();
  // 服务端以后加的用途，这版还不认识：写「积分」
  const label = t(KIND_LABELS[entry.kind] ?? 'credits.label');
  // 打赏 / 转账要写清是给谁、谁给的；对话写标题就够
  const title = entry.title == null ? label : entry.kind === 'CHAT' || entry.kind === 'IMAGE' ? entry.title : `${label} · ${entry.title}`;
  const content = (
    <>
      <View style={styles.entryText}>
        <Text style={styles.entryTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.note}>{formatMoment(new Date(entry.createdAt), i18n.language)}</Text>
      </View>
      <Text style={styles.amount}>{formatDelta(entry.delta, i18n.language)}</Text>
    </>
  );
  if (!onPress) return <View style={styles.entry}>{content}</View>;
  return (
    <CustomPressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={styles.entry}>
      {content}
    </CustomPressable>
  );
}

const APP_TILE = 32;
/** 银行卡 85.6 × 53.98 毫米（ISO 7810 ID-1） */
const BANK_CARD_RATIO = 85.6 / 53.98;

const styles = StyleSheet.create((theme) => ({
  screen: { flex: 1, backgroundColor: theme.colors.surfacePage },
  content: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.md },
  header: { paddingTop: theme.spacing.xs, gap: theme.spacing.sm },
  card: { padding: theme.spacing.lg, borderRadius: theme.borderRadius.lg, backgroundColor: theme.colors.surfaceCard },
  bankCard: { justifyContent: 'space-between', gap: theme.spacing.md },
  cardHead: { flexDirection: 'row', gap: theme.spacing.sm },
  cardHeadText: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.xs,
    borderTopLeftRadius: theme.borderRadius.lg,
    borderTopRightRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.surfaceCard,
  },
  cardMiddle: { paddingHorizontal: theme.spacing.lg, backgroundColor: theme.colors.surfaceCard },
  cardBottom: {
    // 不能矮于圆角，不然圆角会被压小
    height: theme.borderRadius.lg,
    borderBottomLeftRadius: theme.borderRadius.lg,
    borderBottomRightRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.surfaceCard,
  },
  cardTitle: { ...theme.typography.headline2, color: theme.colors.textPrimary },
  balance: { ...theme.typography.title1, color: theme.colors.textPrimary, fontVariant: ['tabular-nums'] },
  value: { ...theme.typography.headline2, color: theme.colors.textTertiary, fontVariant: ['tabular-nums'] },
  kinds: { flexDirection: 'row' },
  kind: { width: '50%', gap: theme.spacing.xxs, paddingRight: theme.spacing.xs },
  kindValue: { ...theme.typography.headline2, color: theme.colors.textPrimary, fontVariant: ['tabular-nums'] },
  kindName: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxxs },
  kindLabel: { ...theme.typography.subtext1, color: theme.colors.textTertiary, flexShrink: 1 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.iconGap, marginTop: theme.spacing.sm },
  dot: { width: 8, height: 8, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.actionPrimary },
  dotLeft: { backgroundColor: theme.colors.surfaceTrack, marginLeft: theme.spacing.xs },
  resets: { flex: 1, textAlign: 'right' },
  bindRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingVertical: theme.spacing.sm },
  bindTitle: { flex: 1, minWidth: 0 },
  appTile: {
    width: APP_TILE,
    height: APP_TILE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.borderRadius.xs,
    backgroundColor: theme.colors.surfaceControl,
  },
  bindAction: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  amount: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary, fontVariant: ['tabular-nums'] },
  entry: { height: 56, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  entryText: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  entryTitle: { ...theme.typography.bodyMedium, color: theme.colors.textPrimary },
  note: { ...theme.typography.subtext2, color: theme.colors.textTertiary, fontVariant: ['tabular-nums'] },
  sheet: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.md },
  footer: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.sm },
}));
