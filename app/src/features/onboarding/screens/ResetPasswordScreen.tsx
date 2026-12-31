/**
 * 对应 m2272 ResetPasswordScreen（根路由 ResetPassword，登录 / 未登录都挂着）。从重置邮件的链接进来：
 * <站点>/reset-password?resetToken=…&email=… → 网页 open.html 拉起 quirk://reset-password?… → deepLinking 导到这里。
 *
 * 布局照参考版：页头左返回（chevron）、中间空、右 Help；标题 Reset password，副标题平时 Enter your new password，出错时红字；
 * 两个密码框（新密码 / 确认新密码）；页脚按钮 Reset password（disableInitialAnimation）。
 * 提交（m2272 t7）：两次不一致 → errors.passwordsDoNotMatch；少于 8 位 → errors.passwordTooShort；
 * ResetPassword{ token, newPassword } 失败 → 副标题显示原因（链接过期 / 密码太短 / 请重试）。
 * 成功：
 * - 带 email（本版邮件都带）→ 直接用新密码登录（m2272 login → completeLogin），进主栈或合作方账号的 OpenDesktop
 * - 不带 email，或自动登录没成功 → toast.passwordReset，回到入口页（登录模式）
 * 本版服务端重置后会吊销所有设备的会话，所以当前已登录的话先登出本机（参考版已登录时提示 passwordUpdated 并返回，本版那个会话已经失效）。
 */
import { CommonActions, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Text, View, type TextInputInstance } from 'react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native-unistyles';

import { AuthInput } from '../../../components/AuthInput';
import { CustomPressable } from '../../../components/CustomPressable';
import { HeaderBackButton } from '../../../components/HeaderIconButton';
import { SafeAreaView } from '../../../components/SafeAreaView';
import { HELP_CENTER_URL } from '@quirk/core/links';
import { repositories } from '@quirk/data';
import type { RootStackParamList } from '../../../navigation/types';
import { useSessionStore } from '@quirk/data/state/session';
import { useToastStore } from '../../../state/toastStore';
import { openInAppBrowser } from '../../../utils/openInAppBrowser';
import { OnboardingFooter } from '../components/OnboardingFooter';
import { OnboardingTitle } from '../components/OnboardingTitle';
import { completeLogin } from '../completeLogin';

/** 和服务端 PASSWORD_MIN_LENGTH 一致（去空白后至少 8 位） */
const PASSWORD_MIN_LENGTH = 8;

export function ResetPasswordScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'ResetPassword'>>();
  const resetToken = params?.resetToken ?? null;
  const email = params?.email?.trim() || null;

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const confirmRef = useRef<TextInputInstance>(null);

  const goBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
  };

  /** 没能自动登录：提示用新密码登录，回到入口页的登录模式 */
  const finishSignedOut = () => {
    useToastStore.getState().showSuccess({ text: t('toast.passwordReset') });
    navigation.dispatch(CommonActions.navigate({ name: 'Onboarding', params: { screen: 'Auth', params: { mode: 'login' } } }));
  };

  const handleSubmit = async () => {
    if (fetching) return;
    if (password !== confirmPassword) {
      setErrorKey('errors.passwordsDoNotMatch');
      return;
    }
    if (password.trim().length < PASSWORD_MIN_LENGTH) {
      setErrorKey('errors.passwordTooShort');
      return;
    }
    if (resetToken == null) {
      setErrorKey('onboarding.resetPassword.errors.expired');
      return;
    }
    setErrorKey(null);
    setFetching(true);
    try {
      const result = await repositories.auth.resetPassword(resetToken, password);
      if (result.ok === false) {
        setErrorKey(result.messageKey);
        return;
      }
      // 服务端已吊销所有设备的会话：本机还挂着登录态的话先清掉（缓存、令牌一起）
      const wasSignedIn = useSessionStore.getState().status === 'signedIn';
      if (wasSignedIn) useSessionStore.getState().signOut();
      if (email == null) {
        if (wasSignedIn) {
          // 刚登出，引导栈这一帧还没挂上，导不到登录页；收起本页，落在引导栈首页
          useToastStore.getState().showSuccess({ text: t('toast.passwordReset') });
          goBack();
        } else {
          finishSignedOut();
        }
        return;
      }
      const login = await repositories.auth.login({ identifier: email, password });
      if (login.ok === false) {
        finishSignedOut();
        return;
      }
      // 先收起本页再切主栈：本页登录前后两组路由里都有，不收起会一直盖在主栈上
      const outcome = await completeLogin({ beforeSignIn: goBack }).catch(() => null);
      if (outcome == null) finishSignedOut();
      else if (outcome === 'desktopOnly') navigation.dispatch(CommonActions.navigate({ name: 'Onboarding', params: { screen: 'OpenDesktop' } }));
    } finally {
      setFetching(false);
    }
  };

  const subtitle = errorKey != null ? t(errorKey) : t('onboarding.resetPassword.subtitle');

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerSlot}>
          <HeaderBackButton onPress={goBack} />
        </View>
        <View style={styles.headerSlot} />
        <View style={[styles.headerSlot, styles.headerActionSlot]}>
          <CustomPressable onPress={() => openInAppBrowser(HELP_CENTER_URL)} haptics={false}>
            <Text style={styles.helpText}>{t('common.help')}</Text>
          </CustomPressable>
        </View>
      </View>
      <KeyboardAvoidingView behavior="padding" style={styles.content}>
        <View style={styles.contentInner}>
          <OnboardingTitle title={t('onboarding.resetPassword.title')} subtitle={subtitle} subtitleColor={errorKey != null ? 'alert' : 'default'} />
          <View style={styles.form}>
            <AuthInput
              placeholder={t('settings.newPassword')}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                setErrorKey(null);
              }}
              onSubmitEditing={() => confirmRef.current?.focus()}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              returnKeyType="next"
              keyboardType="default"
              autoComplete="new-password"
              textContentType="newPassword"
            />
            <AuthInput
              inputRef={confirmRef}
              placeholder={t('settings.confirmNewPassword')}
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                setErrorKey(null);
              }}
              onSubmitEditing={handleSubmit}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus={false}
              returnKeyType="done"
              keyboardType="default"
              autoComplete="new-password"
              textContentType="newPassword"
            />
          </View>
        </View>
      </KeyboardAvoidingView>
      <OnboardingFooter visible disableInitialAnimation onPress={handleSubmit} text={t('onboarding.resetPassword.submit')} loading={fetching} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePaper },
  header: {
    width: '100%',
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
  },
  headerSlot: { width: 60, height: 40, justifyContent: 'center', alignItems: 'flex-start' },
  headerActionSlot: { alignItems: 'flex-end' },
  helpText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
  },
  content: { flex: 1, width: '100%' },
  contentInner: { flex: 1, minHeight: 40, justifyContent: 'center', alignItems: 'center' },
  form: {
    width: '100%',
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.xl,
    gap: theme.spacing.md,
  },
}));
