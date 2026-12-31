/**
 * 首页侧边栏的内容（面板外壳见 HomeDrawerLayout / components/DrawerPanel，规则见 DESIGN.md「侧边栏」）。
 *
 * 2026-12-22 用户定的结构：只放自己的内容和少数功能页，13 行减到 7 行，设置和帮助固定在底部，矮屏也不用滚。
 * - 顶部固定：头像 + 名字（Pro 徽章）+ @用户名（点了去设置，2026-12-24 用户定，之前是去主页）、「N 正在关注  N 粉丝」（点了进关注列表）
 * - 中间滚动：个人主页（底栏没有「我的」，这里是主入口）、收藏（行尾总数）、历史（浏览 / 下载在页内切）、我的数据、画布；分割线；邀请好友。
 *   2026-12-23 用户定：头像下面加一张积分卡（features/credits/DrawerCreditCard，替代 Quirk Pro 行）；游客看到的是一行置灰的「积分」
 * - 底部固定：设置、游戏仓库（2026-12-27 用户要求，只有超级管理员看得到，行尾是几个等审）、帮助与反馈
 * - 游客（2026-12-23 用户要求，之前只列能用的行，和登录后差别太大）：同一套头部和行。头部是灰色人形头像 + 「游客」 + 说明，关注数的位置放登录按钮；
 *   要登录的行置灰，点了弹登录，登录完接着进那一页。末尾多一行首页样式（游客进不了设置，只能在这里切）
 * - 「下载 App」只在网页版有，装了 App 的人用不上
 * 搬走的：动态 → 消息页第一行（features/chat/ActivityRow）；首页样式 → 设置和首页帖子「…」菜单；游戏开发者 → 设置。
 * 点了先关抽屉再跳（抽屉挂在导航器外层，用 navigationRef）。
 */
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, Share, Text, View } from 'react-native';
// 手势库的 ScrollView：面板曾挂在内容层左边界外面（HomeDrawerLayout 里 left: -267，整层右移进来），安卓原生分发触摸时
// 父视图只把落在自己范围里的点交给子视图，RN 自带的 ScrollView 收不到触摸、滑不动（12-17 侧边栏行变高后内容超出一屏才暴露）；
// 手势库按自己的命中测试把触摸直接交给它（面板里的按钮能点也是这个原因）
import { ScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Avatar } from '../../components/Avatar';
import { CustomPressable } from '../../components/CustomPressable';
import { Button } from '../../components/Button';
import { DRAWER_ICON_SIZE, DrawerDivider, DrawerRow } from '../../components/DrawerRow';
import {
  BookmarkIcon,
  BoxIcon,
  ChartIcon,
  CircleArrowDownIcon,
  CreditsIcon,
  FrameIcon,
  HistoryIcon,
  LayoutDashboardIcon,
  LayoutListIcon,
  Rows3Icon,
  SmartphoneIcon,
} from '../../components/icons';
import { AddUserIcon, ContactUsIcon, GearIcon, UserIcon } from '../../components/icons/SvgIcons';
import { DOWNLOAD_URL, HELP_CENTER_URL } from '@quirk/core/links';
import { navigationRef } from '../../navigation/deepLinking';
import { refreshCredits } from '@quirk/data/queries/creditQueries';
import { useSavedCount } from '@quirk/data/queries/profileSearchQueries';
import { useGameRepository, useIsSuperAdmin } from '@quirk/data/queries/superAdminQueries';
import { useSessionStore } from '@quirk/data/state/session';
import { openInAppBrowser } from '../../utils/openInAppBrowser';
import { DrawerCreditCard } from '../credits/DrawerCreditCard';
import { ProUserBadge } from '../shared/pro/ProBadge';
import { isProNow, useProStatus } from '../shared/pro/proGate';
import { useProfile } from '@quirk/data/queries/useProfile';
import { Segments } from '../../components/Segments';
import { SheetMenuModal } from '../../components/SheetMenu';
import { closeHomeDrawer, useHomeDrawerOpen } from './HomeDrawerLayout';
import { requireSignIn } from '../../navigation/requireSignIn';
import { isAppleMobileDevice } from '../../platform/deviceKind';
import { useToastStore } from '../../state/toastStore';
import { setHomeFeedLayout, useHomeFeedLayout } from '../../state/homeFeedLayout';
import type { HomeFeedLayout } from '@quirk/data/models/timeline';

type Item = {
  key: string;
  label: string;
  icon: ReactNode;
  onPress: () => void;
  /** 行尾的当前值 */
  value?: string | null;
  /** 游客不登录也能用；其余的对游客置灰，点了先登录 */
  guestOk?: boolean;
};

const IS_WEB = Platform.OS === 'web';

const go = (route: string, params?: object) => {
  if (!navigationRef.isReady()) return;
  // 从主栈搜索页打开侧边栏时，回到已有的标签导航器，避免再压一套 MainTabs。
  const navigate = navigationRef.navigate as (route: string, params?: object, options?: { pop: boolean }) => void;
  navigate(route, params, { pop: route === 'MainTabs' });
};

export function HomeDrawerMenu() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const user = useSessionStore((s) => s.user);
  const proStatus = useProStatus();
  const isPro = isProNow(proStatus);
  const open = useHomeDrawerOpen();
  const savedCount = useSavedCount(open);
  const isAdmin = useIsSuperAdmin(user != null);
  const toReview = useGameRepository(isAdmin && open).games.filter((g) => g.state === 'pending').length;
  // 每次打开都刷新余额（在别处聊过、到了新的一期）
  useEffect(() => {
    if (open) void refreshCredits();
  }, [open]);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const icon = { size: DRAWER_ICON_SIZE, color: theme.colors.textPrimary };
  /** 要登录的行的图标：游客看到的是灰的 */
  const accountIcon = user ? icon : { ...icon, color: theme.colors.textTertiary };

  /** 先关抽屉再执行 */
  const run = (fn: () => void) => () => {
    closeHomeDrawer();
    fn();
  };
  // 主页栈可能还停在关注列表或别人的资料页。点个人主页时明确回到自己的主页。
  const toProfile = (params: object = { screen: 'ProfileRoot', pop: true }) => go('MainTabs', { screen: 'Profile', params });
  const invite = () => {
    Share.share({ message: t('drawer.inviteMessage', { url: DOWNLOAD_URL }) }).catch(() => {});
  };
  const downloadApk = () => {
    if (isAppleMobileDevice()) {
      useToastStore.getState().showInfo({ text: t('drawer.apkNotOnIos') });
      return;
    }
    // 系统浏览器打开（不用站内浏览器）：/download 302 到最新官网 APK，浏览器直接下载
    Linking.openURL(DOWNLOAD_URL).catch(() => useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') }));
  };

  const groups: Item[][] = [
    [
      { key: 'profile', label: t('drawer.profile'), icon: <UserIcon {...accountIcon} />, onPress: () => toProfile() },
      {
        key: 'saved',
        label: t('settings.allElements'),
        icon: <BookmarkIcon {...accountIcon} />,
        value: user == null || savedCount == null ? null : String(savedCount),
        onPress: () => go('AllElements'),
      },
      { key: 'history', label: t('drawer.history'), icon: <HistoryIcon {...accountIcon} />, onPress: () => go('ElementHistory', { kind: 'views' }) },
      { key: 'creator', label: t('drawer.creatorStats'), icon: <ChartIcon {...accountIcon} />, onPress: () => go('CreatorStats') },
      {
        // For You 画布，推在首页栈里
        key: 'canvas',
        label: t('canvas.label'),
        icon: <FrameIcon {...icon} />,
        onPress: () => go('MainTabs', { screen: 'Home', params: { screen: 'InfiniteCanvas' } }),
        guestOk: true,
      },
    ],
    [
      ...(user ? [] : [{ key: 'credits', label: t('credits.label'), icon: <CreditsIcon {...accountIcon} />, onPress: () => go('Credits') }]),
      // 邀请好友：分享官网下载页
      { key: 'invite', label: t('drawer.invite'), icon: <AddUserIcon {...icon} />, onPress: invite, guestOk: true },
      ...(IS_WEB
        ? [{ key: 'getApp', label: t('drawer.getApp'), icon: <SmartphoneIcon {...icon} />, onPress: () => setDownloadOpen(true), guestOk: true }]
        : []),
    ],
  ];
  /** 游客：要登录的行置灰 */
  const lockedProps = user ? null : { muted: true, hint: t('auth.signIn') };
  const name = user ? user.fullName || user.username || '' : '';

  return (
    <View style={styles.fill}>
      {user ? (
        <>
          <CustomPressable
            accessibilityRole="button"
            accessibilityLabel={name}
            testID="drawer.account"
            onPress={run(() => go('Settings'))}
            style={styles.account}
          >
            <Avatar source={user.avatar ?? null} size="small" seed={user.id} />
            <View style={styles.accountText}>
              <View style={styles.nameLine}>
                <Text style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
                {isPro ? <ProUserBadge /> : null}
              </View>
              {user.username ? (
                <Text style={styles.handle} numberOfLines={1}>
                  {`@${user.username}`}
                </Text>
              ) : null}
            </View>
          </CustomPressable>
          <FollowCounts userId={user.id} onPress={run(() => toProfile({ screen: 'ProfileConnections', params: { userId: user.id } }))} />
        </>
      ) : (
        <>
          <View style={styles.account}>
            <View style={styles.guestAvatar}>
              <UserIcon size={20} color={theme.colors.textTertiary} />
            </View>
            <View style={styles.accountText}>
              <Text style={[styles.name, styles.guestName]} numberOfLines={1}>
                {t('profile.guestName')}
              </Text>
              <Text style={styles.handle}>{t('auth.guestHint')}</Text>
            </View>
          </View>
          <View style={styles.signIn}>
            <Button fullWidth size="regular" text={t('auth.signIn')} testID="drawer.signIn" onPress={run(() => requireSignIn())} />
          </View>
        </>
      )}
      {user ? <DrawerCreditCard onOpen={run(() => go('Credits'))} onUpgrade={run(() => go('Plans'))} /> : null}
      <DrawerDivider />
      <ScrollView style={styles.fill} showsVerticalScrollIndicator={false}>
        {groups.map((items, i) => (
          <View key={items[0]!.key}>
            {i > 0 ? <DrawerDivider /> : null}
            {items.map((item) => (
              <DrawerRow
                key={item.key}
                icon={item.icon}
                label={item.label}
                value={item.value}
                testID={`drawer.${item.key}`}
                onPress={run(item.guestOk ? item.onPress : () => requireSignIn(item.onPress))}
                {...(item.guestOk ? null : lockedProps)}
              />
            ))}
          </View>
        ))}
        {user ? null : <HomeLayoutRow />}
      </ScrollView>
      <DrawerDivider />
      <View style={{ paddingBottom: insets.bottom + theme.spacing.xs }}>
        <DrawerRow
          icon={<GearIcon {...accountIcon} />}
          label={t('settings.title')}
          testID="drawer.settings"
          onPress={run(() => requireSignIn(() => go('Settings')))}
          {...lockedProps}
        />
        {isAdmin ? (
          <DrawerRow
            icon={<BoxIcon {...icon} />}
            label={t('games.repository.title')}
            value={toReview > 0 ? String(toReview) : null}
            testID="drawer.gameRepository"
            onPress={run(() => go('GameRepository'))}
          />
        ) : null}
        <DrawerRow icon={<ContactUsIcon {...icon} />} label={t('drawer.help')} testID="drawer.help" onPress={run(() => openInAppBrowser(HELP_CENTER_URL))} />
      </View>
      {IS_WEB ? (
        <SheetMenuModal
          visible={downloadOpen}
          onClose={() => setDownloadOpen(false)}
          title={t('drawer.getApp')}
          awaitDismiss
          groups={[
            [
              { key: 'android', label: t('drawer.apkDownload'), icon: <CircleArrowDownIcon {...icon} />, onPress: downloadApk },
              // 还没有 iOS 版，提示即将推出（同官网）
              {
                key: 'ios',
                label: t('drawer.iosDownload'),
                icon: <SmartphoneIcon {...icon} />,
                onPress: () => useToastStore.getState().showInfo({ text: t('drawer.iosComingSoon') }),
              },
            ],
          ]}
        />
      ) : null}
    </View>
  );
}

/** 「N 正在关注  N 粉丝」：计数加粗 primary、标签 tertiary（同类产品侧边栏同款）；资料没回来时留着位置，免得下面的行往下跳 */
function FollowCounts({ userId, onPress }: { userId: string; onPress: () => void }) {
  const { t } = useTranslation();
  const { profile } = useProfile({ userId });
  if (!profile) return <View style={styles.counts} />;
  return (
    <CustomPressable accessibilityRole="button" onPress={onPress} style={styles.counts}>
      <Text style={styles.countLabel}>
        <Text style={styles.count}>{profile.followingCount}</Text> {t('profile.followingLabel')}
      </Text>
      <Text style={styles.countLabel}>
        <Text style={styles.count}>{profile.followerCount}</Text> {t('profile.followersLabel', { count: profile.followerCount })}
      </Text>
    </CustomPressable>
  );
}

/** 首页样式，只给游客（登录用户在设置里切）：瀑布流 / 时间线（推荐 / 关注 / #话题 一起换）；两段只画图标，文字留给读屏 */
function HomeLayoutRow() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const layout = useHomeFeedLayout();
  const options: ComponentProps<typeof Segments<HomeFeedLayout>>['options'] = [
    { value: 'masonry', label: t('drawer.layoutMasonry'), Icon: LayoutDashboardIcon },
    { value: 'timeline', label: t('drawer.layoutTimeline'), Icon: Rows3Icon },
  ];
  return (
    <DrawerRow
      icon={<LayoutListIcon size={DRAWER_ICON_SIZE} color={theme.colors.textPrimary} />}
      label={t('drawer.homeLayout')}
      trailing={<Segments testIDPrefix="drawer.layout" value={layout} options={options} onChange={setHomeFeedLayout} />}
    />
  );
}

const styles = StyleSheet.create((theme) => ({
  fill: { flex: 1 },
  account: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs },
  signIn: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs },
  accountText: { flex: 1, minWidth: 0, gap: theme.spacing.xxxs },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xxs },
  name: { ...theme.typography.headline2, color: theme.colors.textPrimary, flexShrink: 1 },
  // 同 Avatar small 40
  guestAvatar: {
    width: 40,
    height: 40,
    borderRadius: theme.borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceControl,
  },
  guestName: { color: theme.colors.textTertiary },
  handle: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
  counts: { height: 34, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.md },
  count: { ...theme.typography.subtext1Bold, color: theme.colors.textPrimary },
  countLabel: { ...theme.typography.subtext1, color: theme.colors.textTertiary },
}));
