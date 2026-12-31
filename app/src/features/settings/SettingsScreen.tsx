/**
 * 设置页（m3008 SettingsScreen + m2285 SettingsHeader + m3012 SettingsRow）。
 *
 * 结构（数值全部取自原模块样式表）：
 * - 页面底色 `colors.surfaceGroupedPage`（#F2F1F0），左右内距 16
 * - 页头（m2285）：返回按钮 HEADER_CONTROL_SIZE 40、圆角 20、白底 + `shadows.raised`；
 *   标题绝对居中，typography.headline2，右边一个同宽的占位
 * - 顶部两张卡：`settingCardContainer` row、gap 16、marginTop 12；
 *   每张 `innerContainer` flex 1、底 `colors.surfaceSheet`（浅色白、深色 #212020）、圆角 20、padding 16、gap 16
 *   左卡是头像（Avatar 默认 small 40）+ 用户名 + "Edit profile"；参考版右卡是 2×2 预览图 + "All Elements" + "N Saves"，
 *   本版 2026-12-16 All Elements 挪成通用分组第一行；右卡是积分（2026-12-24 用户定，进「我的积分」，副标题写积分值多少钱）
 * - 分组标题 `groupTitle`：12 / 500 tertiary、marginTop 24、marginBottom 8、marginLeft 16
 * - 行组 `settingOption`：底 `colors.surfaceSheet`，首行上圆角 24、末行下圆角 24，行与行之间 hairline 分隔线
 *   （色 `colors.surfaceGroupedPage`）
 * - 页脚：alignItems center、paddingVertical 28、gap 16，Logo + 版本号 / Build 两行
 *   （12 / 14 tertiary）
 *
 * Appearance / Haptics 点开是底部面板；Sign out 弹确认框。
 * 页头抽成了 SettingsHeader（设置子页共用）。
 * 已实现的子页面：Edit profile、All Elements、Account details、Content filtering、Language、
 * Blocked accounts；其余还是提示框。
 */
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { SettingsGroup, SettingsGroupTitle, SettingsRow } from '../../components/SettingsGroup';
import { ScreenHeader } from '../../components/ScreenHeader';
import { appAlert } from '../../components/AppAlert';
import { Avatar } from '../../components/Avatar';
import { CustomPressable } from '../../components/CustomPressable';
import { QuirkMark } from '../../components/icons/QuirkMark';
import { Logo } from '../../components/icons/Logo';
import {
  BellIcon,
  BlockedUserIcon,
  CameraRollIcon,
  ContactUsIcon,
  ContactsIcon,
  EyeOffIcon,
  FilterIcon,
  GearIcon,
  GlobalIcon,
  GroupIcon,
  InstagramIcon,
  SignOutIcon,
  VoiceIcon,
} from '../../components/icons/SvgIcons';
import { repositories, useCurrentUser } from '@quirk/data';
import { useSessionStore } from '@quirk/data/state/session';
import { APP_BUILD_NUMBER, APP_VERSION } from '../../config/appInfo';
import { preferencesStore, useAppearance, useHapticsEnabled } from '../../state/preferences';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { SettingsSheet } from './SettingsSheet';
import { useSettingsPermissions, type PermissionLabel } from './useSettingsPermissions';
import { useAllElements } from '@quirk/data/queries/profileSearchQueries';
import { useScreenFocusEffect } from '@quirk/core/screenFocus';
import { refreshCreditsOnFocus } from '@quirk/data/queries/creditQueries';
import { useCreditStore } from '@quirk/data/state/creditStore';
import { formatCreditsValue } from '../credits/creditFormat';
import { BookmarkIcon, Gamepad2Icon, LayoutListIcon, CreditsIcon } from '../../components/icons';
import { COMMUNITY_URL, HELP_CENTER_URL, INSTAGRAM_URL } from '@quirk/core/links';
import { openInAppBrowser } from '../../utils/openInAppBrowser';
import { setHomeFeedLayout, useHomeFeedLayout } from '../../state/homeFeedLayout';
import { getLanguageNativeLabel } from './LanguageScreen';
import { useRefreshSessionUserOnFocus } from './refreshSessionUser';
import { unregisterPushToken } from '../push/usePushNotifications';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';

type Props = {
  navigation: { goBack: () => void; navigate: (route: string, params?: object) => void };
};

export function SettingsScreen({ navigation }: Props) {
  // 点顶栏回顶（2026-12-19，state/scrollToTop）
  const scrollToTopRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(scrollToTopRef);
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const user = useCurrentUser();
  // 本版 2026-11-26：卡片头像 / 用户名按服务端刷新（会话快照可能是旧的）
  useRefreshSessionUserOnFocus();

  const credits = useCreditStore((s) => s.account?.balance ?? null);
  useScreenFocusEffect(refreshCreditsOnFocus);

  const appearance = useAppearance();
  const hapticsEnabled = useHapticsEnabled();
  const homeLayout = useHomeFeedLayout();
  const [sheet, setSheet] = useState<'appearance' | 'homeLayout' | 'haptics' | null>(null);

  // 参考版设置页整页覆盖，底部动态栏收起来
  useHideDynamicBar();
  // 「全部元素」：m3009 用 GetAllElementsUser——计数取 allElements.meta.count。
  // 之前计数读主页资料 statistics.numberOfElements（只算主页作品，收进合集的不算，显示 0）（2026-11-24 改）。
  // 本版 2026-12-16：从右上卡片挪成通用分组的一行，计数放行尾，不再有 2×2 预览
  const elementCount = useAllElements().totalCount;

  const permissions = useSettingsPermissions();
  const permissionStatus = (label: PermissionLabel | undefined) => (label == null ? undefined : t(`settings.${label}`));
  const permissionVariant = (label: PermissionLabel | undefined) => (label === 'noAccess' ? ('alert' as const) : ('muted' as const));

  // m3013：权限行都是跳系统设置
  const openSystemSettings = () => {
    Linking.openSettings().catch(() => {});
  };

  // m3013 openURL 包装：打不开时提示 errors.unableToOpenLink
  const openExternal = (url: string) => {
    Linking.openURL(url).catch(() => appAlert(t('errors.error'), t('errors.unableToOpenLink')));
  };

  // m3013：先试 Instagram App 深链（instagram://user?username=参考版），装了就打开 App，否则打开网页。
  // Quirk 还没有 Instagram 账号（2026-11-24），先打开 uniiapp.com 的占位页；有了账号再恢复 App 深链
  const openQuirkInstagram = () => openExternal(INSTAGRAM_URL);

  /** A-4：登出时等服务端回应的上限 */
  const LOGOUT_WAIT_MS = 3000;
  const confirmSignOut = () => {
    appAlert(t('settings.signOutConfirmTitle'), t('settings.signOutConfirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.signOut'),
        style: 'destructive',
        onPress: () => {
          // A-4（2026-11-18 用户同意改这里）：先通知服务端吊销刷新令牌（要在清令牌之前发），失败也照样清本地；
          // 最多等 LOGOUT_WAIT_MS，弱网时不让用户卡在设置页。
          // 推送（2026-12-08）：先注销这台设备的推送令牌（参考版 A-17 同样先 DeregisterPushNotificationToken 再 Logout）
          const logout = unregisterPushToken().then(() => repositories.auth.logout());
          void Promise.race([logout.catch(() => {}), new Promise((resolve) => setTimeout(resolve, LOGOUT_WAIT_MS))]).then(() =>
            useSessionStore.getState().signOut(),
          );
        },
      },
    ]);
  };

  const iconColor = theme.colors.textPrimary;

  return (
    <View style={styles.root}>
      <ScreenHeader transparent title={t('settings.title')} onBack={navigation.goBack} />

      <ScrollView ref={scrollToTopRef as never} style={styles.scroll} contentContainerStyle={[styles.container, { paddingBottom: insets.bottom }]}>
        <View style={styles.settingCardContainer}>
          <CustomPressable
            accessibilityRole="button"
            accessibilityLabel={t('settings.editProfile')}
            onPress={() => navigation.navigate('EditProfile')}
            style={styles.innerContainer}
          >
            <Avatar source={user?.avatar ?? null} size="small" seed={user?.id} />
            <View style={styles.nameContainer}>
              <Text style={styles.name} numberOfLines={1}>
                {user?.username ?? ''}
              </Text>
              <Text style={styles.editText}>{t('settings.editProfile')}</Text>
            </View>
          </CustomPressable>

          <CustomPressable
            accessibilityRole="button"
            accessibilityLabel={t('credits.label')}
            testID="settings.credits"
            onPress={() => navigation.navigate('Credits')}
            style={styles.innerContainer}
          >
            <View style={styles.creditsBadge}>
              <CreditsIcon size={24} color={iconColor} strokeWidth={1.75} />
            </View>
            <View style={styles.nameContainer}>
              <Text style={styles.name} numberOfLines={1}>
                {t('credits.label')}
              </Text>
              {/* 没取到时留着位置，不写 0 */}
              <Text style={styles.editText} numberOfLines={1}>
                {credits == null ? ' ' : formatCreditsValue(credits, i18n.language)}
              </Text>
            </View>
          </CustomPressable>
        </View>

        <SettingsGroupTitle title={t('settings.general')} />
        <SettingsGroup>
          <SettingsRow
            icon={<BookmarkIcon size={24} color={iconColor} />}
            title={t('settings.allElements')}
            value={elementCount == null ? undefined : String(elementCount)}
            onPress={() => navigation.navigate('AllElements')}
          />
          <SettingsRow
            icon={<GearIcon size={24} color={iconColor} />}
            title={t('settings.accountDetails')}
            onPress={() => navigation.navigate('AccountDetails')}
          />
          <SettingsRow
            icon={<EyeOffIcon size={24} color={iconColor} />}
            title={t('settings.contentFiltering')}
            onPress={() => navigation.navigate('ContentFiltering')}
          />
          {/* AI 助手（2026-12-17）：填自己的 OpenAI 兼容接口 */}
          <SettingsRow
            icon={<QuirkMark size={24} color={iconColor} outline strokeWidth={2} />}
            title={t('assistantSettings.title')}
            onPress={() => navigation.navigate('AssistantSettings')}
          />
          {/* 做网页游戏的人用的后台（2026-12-22 用户定从首页侧边栏搬来） */}
          <SettingsRow
            icon={<Gamepad2Icon size={24} color={iconColor} />}
            title={t('drawer.gameDeveloper')}
            onPress={() => navigation.navigate('GameDeveloper')}
          />
        </SettingsGroup>

        <SettingsGroupTitle title={t('settings.permissions')} />
        <SettingsGroup>
          <SettingsRow
            icon={<CameraRollIcon size={24} color={iconColor} />}
            title={t('settings.cameraRoll')}
            value={permissionStatus(permissions?.cameraRoll)}
            tone={permissionVariant(permissions?.cameraRoll)}
            onPress={openSystemSettings}
          />
          <SettingsRow
            icon={<ContactsIcon size={24} color={iconColor} />}
            title={t('settings.contacts')}
            value={permissionStatus(permissions?.contacts)}
            tone={permissionVariant(permissions?.contacts)}
            onPress={openSystemSettings}
          />
          {/* iOS 还没有推送（要苹果开发者账号的推送证书），不放点了没用的行 */}
          {Platform.OS === 'ios' ? null : (
            <SettingsRow
              icon={<BellIcon size={24} color={iconColor} />}
              title={t('settings.pushNotifications')}
              value={permissionStatus(permissions?.push)}
              tone={permissionVariant(permissions?.push)}
              onPress={openSystemSettings}
            />
          )}
        </SettingsGroup>

        <SettingsGroupTitle title={t('settings.other')} />
        <SettingsGroup>
          <SettingsRow
            icon={<FilterIcon size={24} color={iconColor} />}
            title={t('settings.appearance')}
            value={t(`settings.${appearance}`)}
            onPress={() => setSheet('appearance')}
          />
          {/* 首页样式（2026-12-22 用户定从首页侧边栏搬来） */}
          <SettingsRow
            icon={<LayoutListIcon size={24} color={iconColor} />}
            title={t('drawer.homeLayout')}
            value={t(homeLayout === 'masonry' ? 'drawer.layoutMasonry' : 'drawer.layoutTimeline')}
            onPress={() => setSheet('homeLayout')}
          />
          <SettingsRow
            icon={<GlobalIcon size={24} color={iconColor} />}
            title={t('settings.language')}
            // m3013：当前语言的 nativeLabel（KI-33）
            value={getLanguageNativeLabel(i18n.resolvedLanguage ?? i18n.language)}
            onPress={() => navigation.navigate('Language')}
          />
          <SettingsRow
            icon={<VoiceIcon size={24} color={iconColor} />}
            title={t('settings.haptics')}
            value={hapticsEnabled ? t('settings.on') : t('settings.off')}
            onPress={() => setSheet('haptics')}
          />
          <SettingsRow
            icon={<BlockedUserIcon size={24} color={iconColor} />}
            title={t('settings.blockedAccounts')}
            onPress={() => navigation.navigate('BlockedAccounts')}
          />
          <SettingsRow icon={<InstagramIcon size={24} color={iconColor} />} title={t('settings.followQuirk')} onPress={openQuirkInstagram} />
          <SettingsRow
            icon={<ContactUsIcon size={24} color={iconColor} />}
            title={t('settings.getSupport')}
            onPress={() => openInAppBrowser(HELP_CENTER_URL)}
          />
          <SettingsRow icon={<GroupIcon size={24} color={iconColor} />} title={t('settings.joinCommunity')} onPress={() => openExternal(COMMUNITY_URL)} />
          <SettingsRow icon={<ContactUsIcon size={24} color={iconColor} />} title={t('settings.contactUs')} onPress={() => openInAppBrowser(HELP_CENTER_URL)} />
        </SettingsGroup>

        <View style={styles.spacer} />

        <SettingsGroup>
          <SettingsRow destructive icon={<SignOutIcon size={24} color={theme.colors.danger} />} title={t('settings.signOut')} onPress={confirmSignOut} />
        </SettingsGroup>

        <View style={styles.footer}>
          <Logo width={32} height={32} color={iconColor} />
          <View style={styles.footerContainer}>
            <Text style={styles.footerText}>{t('settings.version', { version: APP_VERSION })}</Text>
            <Text style={styles.footerText}>{t('settings.buildNumber', { buildNumber: APP_BUILD_NUMBER })}</Text>
          </View>
        </View>
      </ScrollView>

      <SettingsSheet
        visible={sheet === 'appearance'}
        title={t('settings.appearance')}
        value={appearance}
        options={[
          { value: 'system' as const, label: t('settings.system') },
          { value: 'light' as const, label: t('settings.light') },
          { value: 'dark' as const, label: t('settings.dark') },
        ]}
        onSelect={(value) => {
          preferencesStore.set({ appearance: value });
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />

      <SettingsSheet
        visible={sheet === 'homeLayout'}
        title={t('drawer.homeLayout')}
        value={homeLayout}
        options={[
          { value: 'masonry' as const, label: t('drawer.layoutMasonry') },
          { value: 'timeline' as const, label: t('drawer.layoutTimeline') },
        ]}
        onSelect={(value) => {
          setHomeFeedLayout(value);
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />

      <SettingsSheet
        visible={sheet === 'haptics'}
        title={t('settings.haptics')}
        value={hapticsEnabled ? 'on' : 'off'}
        options={[
          { value: 'on' as const, label: t('settings.on') },
          { value: 'off' as const, label: t('settings.off') },
        ]}
        onSelect={(value) => {
          preferencesStore.set({ hapticsEnabled: value === 'on' });
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: {
    flex: 1,
    backgroundColor: theme.colors.surfaceGroupedPage,
  },
  scroll: {
    flex: 1,
  },
  // m3008 container
  container: {
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.md,
  },
  settingCardContainer: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: theme.spacing.md,
    marginTop: theme.spacing.sm,
  },
  // m3008 innerContainer / settingOption 都是 sheetBackground：浅色同白，深色 #212020（之前用 background，深色和页面底色 #141414 一样，卡片看不出来）
  innerContainer: {
    flex: 1,
    backgroundColor: theme.colors.surfaceSheet,
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.md,
    gap: theme.spacing.md,
  },
  name: {
    ...theme.typography.headline2,
    color: theme.colors.textPrimary,
  },
  editText: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
  },
  nameContainer: {
    gap: theme.spacing.xxs,
  },
  // 积分卡片左上的图标底：和左卡头像同为 40 圆
  creditsBadge: {
    width: 40,
    height: 40,
    borderRadius: theme.borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceGroupedPage,
  },
  spacer: {
    height: 20,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: theme.spacing.xl,
    gap: theme.spacing.md,
  },
  footerContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.xxs,
  },
  footerText: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
  },
}));
