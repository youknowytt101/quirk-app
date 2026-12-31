/**
 * AI 页自己的侧边栏（2026-12-22 用户要求，排版参考同类 AI 助手手机端的侧边栏）。外壳、手势、开合同首页侧边栏（HomeDrawerLayout），
 * 在 AI 页打开时画这份，其他页还是首页那份。原来 AI 页右上角的 新对话 / 额度 / 历史 都搬到这里。
 * - 顶部：标志 + Quirk AI
 * - 积分卡和首页侧边栏同一张（DrawerCreditCard，2026-12-30 用户要求）；游客和用自己接口的没有卡，是一行「今日额度」，点了开面板
 * - 设置：进 AI 的设置页（2026-12-30 用户要求名字从「AI 设置」改成「设置」）。2026-12-22 用户定去掉两行：「历史对话」（面板和下面的列表是同一份）、「操作权限」（设置页第一行就是）
 * - 历史对话：自己的对话，几页的都在（私密的不列），点了回到它所属的那一页；长按删除；到底翻页；标题右边「全部删除」（先问）
 * - 底部：左边头像 + 名字（去自己的主页，游客去登录），右边「新对话」实心胶囊（开在当前页）
 * 列表用手势库的 FlatList，原因同 HomeDrawerMenu 的 ScrollView。
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { FlatList } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Button } from '../../components/Button';
import { appAlert } from '../../components/AppAlert';
import { Avatar } from '../../components/Avatar';
import { CustomPressable } from '../../components/CustomPressable';
import { DRAWER_ICON_SIZE, DrawerDivider, DrawerRow } from '../../components/DrawerRow';
import { GaugeIcon, SquarePenIcon } from '../../components/icons';
import { QuirkMark } from '../../components/icons/QuirkMark';
import { GearIcon } from '../../components/icons/SvgIcons';
import { useAssistantConversations } from '@quirk/data/queries/assistantQueries';
import { useIsSuperAdmin } from '@quirk/data/queries/superAdminQueries';
import { forgetAssistantConversation, newAssistantChat, openAssistantConversation, useAssistantStore } from '@quirk/data/state/assistantStore';
import { useSessionStore } from '@quirk/data/state/session';
import { navigationRef } from '../../navigation/deepLinking';
import { requireSignIn } from '../../navigation/requireSignIn';
import { useToastStore } from '../../state/toastStore';
import { DrawerCreditCard } from '../credits/DrawerCreditCard';
import { closeHomeDrawer, useHomeDrawerOpen } from '../home/HomeDrawerLayout';
import { openAssistantUsage } from './assistantPanel';
import { confirmRemoveConversation } from './confirmRemoveConversation';
import { leavePrivate } from './leavePrivate';

const MARK_SIZE = 24;

const go = (route: string, params?: object) => {
  if (navigationRef.isReady()) (navigationRef.navigate as (route: string, params?: object) => void)(route, params);
};

/** 先关侧边栏再执行 */
const run = (fn: () => void) => () => {
  closeHomeDrawer();
  fn();
};

export function AssistantDrawerMenu() {
  // 换账号整份重来：列表属于上一个身份
  const userId = useSessionStore((s) => s.user?.id ?? 'guest');
  return <Menu key={userId} />;
}

function Menu() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const user = useSessionStore((s) => s.user);
  const open = useHomeDrawerOpen();
  const isAdmin = useIsSuperAdmin(open);
  const status = useAssistantStore((s) => s.status);
  const byCredits = user != null && status?.source !== 'OWN';
  const currentId = useAssistantStore((s) => s.chats[s.space].conversationId);
  const { items, error, loadMore, remove, removeAll } = useAssistantConversations(open);
  const color = theme.colors.textPrimary;
  const name = user ? user.fullName || user.username || '' : t('auth.signIn');
  const used = !status?.available
    ? null
    : status.chatLimit == null
      ? t('assistant.usage.unlimited')
      : t('assistant.usage.usedOf', { used: status.chatUsed, limit: status.chatLimit });

  const rows: { key: string; label: string; icon: ReactNode; value?: string | null; onPress: () => void }[] = [
    ...(byCredits
      ? []
      : [
          {
            key: 'usage',
            label: t('assistant.usage.title'),
            icon: <GaugeIcon size={DRAWER_ICON_SIZE} color={color} />,
            value: used,
            onPress: () => openAssistantUsage(),
          },
        ]),
    {
      key: 'settings',
      label: t('settings.title'),
      icon: <GearIcon size={DRAWER_ICON_SIZE} color={color} />,
      onPress: () => requireSignIn(() => go('AssistantSettings')),
    },
  ];

  const confirmRemoveAll = () =>
    appAlert(t('assistant.deleteAllConfirm'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('assistant.deleteAll'),
        style: 'destructive',
        onPress: () => {
          removeAll().then(
            () => forgetAssistantConversation(null),
            () => useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') }),
          );
        },
      },
    ]);

  return (
    <View style={styles.fill}>
      <View style={styles.brand}>
        <QuirkMark size={MARK_SIZE} color={color} />
        <Text style={styles.brandName}>Quirk AI</Text>
      </View>
      {byCredits ? <DrawerCreditCard onOpen={run(() => go('Credits'))} onUpgrade={run(() => go('Plans'))} /> : null}
      {rows.map((row) => (
        <DrawerRow key={row.key} icon={row.icon} label={row.label} value={row.value} testID={`assistantDrawer.${row.key}`} onPress={run(row.onPress)} />
      ))}
      <DrawerDivider />
      <View style={styles.sectionRow}>
        <Text style={styles.section}>{t('assistant.historyTitle')}</Text>
        {items && items.length > 0 ? (
          <CustomPressable accessibilityRole="button" testID="assistantDrawer.deleteAll" onPress={confirmRemoveAll} hitSlop={8}>
            <Text style={styles.section}>{t('assistant.deleteAll')}</Text>
          </CustomPressable>
        ) : null}
      </View>
      <FlatList
        data={items ?? []}
        keyExtractor={(c) => c.id}
        style={styles.fill}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={items ? <Text style={styles.empty}>{t(error ? 'errors.pleaseTryAgain' : 'assistant.historyEmpty')}</Text> : undefined}
        renderItem={({ item }) => (
          <CustomPressable
            accessibilityRole="button"
            accessibilityState={{ selected: item.id === currentId }}
            onPress={run(() => leavePrivate(() => void openAssistantConversation(item.id, item.space === 'admin' && !isAdmin ? 'ask' : item.space), t))}
            onLongPress={() => confirmRemoveConversation(item, remove, forgetAssistantConversation, t)}
            style={[styles.recent, item.id === currentId ? styles.recentCurrent : null]}
          >
            <Text style={styles.recentTitle} numberOfLines={1}>
              {item.title || t('assistant.untitled')}
            </Text>
          </CustomPressable>
        )}
      />
      <View style={[styles.footer, { paddingBottom: insets.bottom + theme.spacing.sm }]}>
        <CustomPressable
          accessibilityRole="button"
          accessibilityLabel={name}
          testID="assistantDrawer.profile"
          onPress={run(() => (user ? go('MainTabs', { screen: 'Profile', params: { screen: 'ProfileRoot', pop: true } }) : requireSignIn()))}
          style={styles.me}
        >
          <Avatar source={user?.avatar ?? null} size="smallPlus" seed={user?.id ?? 'guest'} />
          <Text style={styles.meName} numberOfLines={1}>
            {name}
          </Text>
        </CustomPressable>
        <Button
          testID="assistantDrawer.newChat"
          size="regular"
          text={t('assistant.newChat')}
          leftIcon={<SquarePenIcon size={20} color={theme.colors.onAction} />}
          onPress={run(() => leavePrivate(() => newAssistantChat(), t))}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  fill: { flex: 1 },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    // 标志和下面的图标同宽、同间距，两列各自对齐
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.xs,
    paddingBottom: theme.spacing.md,
  },
  brandName: { ...theme.typography.headline2, color: theme.colors.textPrimary },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  section: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  list: { paddingHorizontal: theme.spacing.xs, paddingBottom: theme.spacing.sm },
  empty: { ...theme.typography.subtext1, color: theme.colors.textTertiary, paddingHorizontal: theme.spacing.xs },
  recent: { height: 40, justifyContent: 'center', paddingHorizontal: theme.spacing.xs, borderRadius: theme.borderRadius.sm },
  recentCurrent: { backgroundColor: theme.colors.surfaceCardInner },
  recentTitle: { ...theme.typography.subtext1, color: theme.colors.textPrimary },
  footer: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.sm },
  me: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  meName: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary, flexShrink: 1 },
}));
