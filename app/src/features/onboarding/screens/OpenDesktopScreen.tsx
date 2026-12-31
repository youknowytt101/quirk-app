/**
 * 「去桌面端打开」页（m3640 OpenDesktopScreen，路由 OpenDesktop，注册在引导栈 m3523）。
 * 入口：登录后账号带认证主页（合作方）→ m2211 finalizeDesktopOnlySession 返回 requiresDesktop →
 * m3537 handleLoginResult 把引导栈 reset 到这里。页面上没有返回 / 继续，只能去桌面端。
 *
 * 参考版结构与样式（m3640 StyleSheet）：
 * - container：absoluteFill、居中、colors.surfacePage、overflow hidden
 * - 背景 MaintenanceOrbit（m1205，见 MaintenanceOrbit.tsx）
 * - content { width 100%、maxWidth 320、居中、gap spacing.xxxl、zIndex 1 }：
 *   AnimatedLogo（m1204：animated、size 28、colors.textPrimary，2000ms 一圈 linear 重复）+ copy
 * - copy { width 100%、居中、gap spacing.sm }：
 *   title（typography.title3、primary、居中、单行）"Open on desktop"；
 *   subtitle（regular、tertiary、alignSelf center、maxWidth 180、居中）；
 *   链接 CustomPressable（haptics false，a11y openDesktop.openPartnerToolsA11y）里 link 文字（regular、tertiary、居中）
 *   "参考版合作页 ↗"，点按 Linking.openURL('参考版合作页')（系统浏览器，不是应用内浏览器）
 */
import { usePreventRemove } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { PARTNER_TOOLS_URL } from '@quirk/core/links';
import { CustomPressable } from '../../../components/CustomPressable';
import { LogoSpinner } from '../../../components/LogoSpinner';
import { MaintenanceOrbit } from '../../../components/MaintenanceOrbit';

/** m1204 AnimatedLogo：withRepeat(withTiming(360, {duration 2000, linear}), -1) */
const ANIMATED_LOGO_DURATION_MS = 2000;

export function OpenDesktopScreen() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  // 参考版是 reset 进来的（栈里只有本页），没有可返回的页面；本版是 navigate 进来，挡掉返回 / 手势
  usePreventRemove(true, () => {});
  return (
    <View style={styles.container}>
      <MaintenanceOrbit />
      <View style={styles.content}>
        <LogoSpinner size={28} durationMs={ANIMATED_LOGO_DURATION_MS} tintColor={theme.colors.textPrimary} />
        <View style={styles.copy}>
          <Text style={styles.title} numberOfLines={1}>
            {t('openDesktop.title')}
          </Text>
          <Text style={styles.subtitle}>{t('openDesktop.subtitle')}</Text>
          <CustomPressable
            accessibilityRole="link"
            accessibilityLabel={t('openDesktop.openPartnerToolsA11y')}
            haptics={false}
            onPress={() => {
              Linking.openURL(PARTNER_TOOLS_URL).catch(() => {});
            }}
          >
            <Text style={styles.link}>{t('openDesktop.linkLabel')}</Text>
          </CustomPressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfacePage,
    overflow: 'hidden',
  },
  content: {
    width: '100%',
    maxWidth: 320,
    alignItems: 'center',
    gap: theme.spacing.xxxl,
    zIndex: 1,
  },
  copy: {
    width: '100%',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  title: {
    ...theme.typography.title3,
    color: theme.colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
    alignSelf: 'center',
    maxWidth: 180,
    textAlign: 'center',
  },
  link: {
    ...theme.typography.subtext1,
    color: theme.colors.textTertiary,
    textAlign: 'center',
  },
}));
