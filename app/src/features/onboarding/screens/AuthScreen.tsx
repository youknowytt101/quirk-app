/**
 * 入口页（路由 Auth，未登录栈唯一的页面）。本版 2026-12-06 用户定：去掉介绍动画和姓名 / 年龄 / 性别 / 兴趣这些分步注册，
 * 登录和注册放在同一页，底部一行文字链接切换两种模式。
 *
 * - 登录：用户名（邮箱注册开关 enable_email_signup 开着时是「邮箱或用户名」）+ 密码；开关开着才有「忘记密码」
 *   （m3629：确认后 requestPasswordReset，受理后 30 秒冷却）。
 * - 注册：显示名 +（开关开着时）邮箱 + 用户名 + 密码 + 出生日期，一次提交（repositories.auth.signUp）。
 *   显示名和用户名分开（同 X）：显示名随便写、可重名；用户名全站唯一，只能 a-z 0-9 _ .（2~30 位，服务端 USERNAME_PATTERN）。
 *   用户名没手动改过时按显示名自动填服务端给的第一个候选，手动改过就不再覆盖（清空后恢复自动）。
 *   用户名框下面实时显示可用性；提交前再查一次，不可用就不提交。
 *   出生日期（2026-12-30 用户要求）：必填，点了弹日期选择。选择框从今天开始，不预先停在成年人的年份，也不在页面上说要满几岁；
 *   不满 SIGNUP_MIN_AGE 的不建号，只说现在不能创建。填的就是账号资料里的生日，决定能不能揭开露骨内容（shared/tiles/revealContent）。
 * - 默认模式：带了 mode 参数按参数；有没走完的注册（signupSession，比如建号后断网）落在注册模式，其余是登录模式。
 * - 成功：completeLogin 写登录态，登录弹层随之收起，回到原来的页面；合作方账号（认证主页）进 OpenDesktop。
 * - 2026-12-13 起是盖在主栈上的弹层（游客浏览，navigation/RootNavigator.tsx）：左上角关闭，回去接着当游客。
 */
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Text, View, type TextInputInstance } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { LogoSpinner } from '../../../components/LogoSpinner';
import { appAlert } from '../../../components/AppAlert';
import { AuthInput } from '../../../components/AuthInput';
import { Button } from '../../../components/Button';
import { CustomPressable } from '../../../components/CustomPressable';
import { DatePickerDialog } from '../../../components/DatePickerDialog';
import { CloseIcon } from '../../../components/icons/AppIcons';
import { Logo } from '../../../components/icons/Logo';
import { SafeAreaView } from '../../../components/SafeAreaView';
import { ageOf, formatDobDisplayValue, normalizeDob, parseDobInputDate } from '@quirk/core/dob';
import { HELP_CENTER_URL, PRIVACY_POLICY_URL, TERMS_OF_SERVICE_URL } from '@quirk/core/links';
import { repositories, signupSession, type SignupErrorField, type UsernameStatus } from '@quirk/data';
import { SIGNUP_MIN_AGE } from '@quirk/data/models/auth';
import { isEmailSignupEnabled } from '@quirk/data/repositories/FeatureFlagRepository';
import type { AuthMode, OnboardingStackParamList } from '../../../navigation/types';
import { useAppConfigStore } from '@quirk/data/state/appConfigStore';
import { openInAppBrowser } from '../../../utils/openInAppBrowser';
import { OnboardingTitle } from '../components/OnboardingTitle';
import { completeLogin } from '../completeLogin';

/** 和服务端 PASSWORD_MIN_LENGTH 一致（去空白后至少 8 位） */
const PASSWORD_MIN_LENGTH = 8;
/** 显示名最长 50（同 X；服务端上限 100） */
const DISPLAY_NAME_MAX_LENGTH = 50;
/** 服务端 USERNAME_PATTERN 的上限 */
const USERNAME_MAX_LENGTH = 30;
const SUGGEST_DEBOUNCE_MS = 400;
const STATUS_DEBOUNCE_MS = 300;
/** m3629 slot22：重发冷却秒数 */
const RESEND_COOLDOWN_SECONDS = 30;
/** 出生日期最早能选到哪天（同账号资料页） */
const MIN_BIRTHDAY = new Date(1920, 0, 1);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldError = { field: SignupErrorField; messageKey: string };

/** m1642 parseEmailInput：去掉所有空白，@ 之后转小写 */
function parseEmailInput(value: string): string {
  const compact = value.replace(/\s+/g, '');
  const at = compact.indexOf('@');
  if (at === -1) return compact;
  return `${compact.slice(0, at)}@${compact.slice(at + 1).toLowerCase()}`;
}

/** 用户名框只收用户名能用的形态：去空白和 @、转小写（服务端 normalizeUsername 也是小写） */
const normalizeUsernameInput = (text: string) => text.replace(/[\s@]/g, '').toLowerCase();

export function AuthScreen() {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const navigation = useNavigation<NativeStackNavigationProp<OnboardingStackParamList, 'Auth'>>();
  const { params } = useRoute<RouteProp<OnboardingStackParamList, 'Auth'>>();
  // 订阅开关快照，开关刷新后跟着重画
  useAppConfigStore((s) => s.flags);
  const emailEnabled = isEmailSignupEnabled(repositories.flags);

  const [mode, setMode] = useState<AuthMode>(() => params?.mode ?? (signupSession.get() != null ? 'signup' : 'login'));
  useEffect(() => {
    if (params?.mode != null) setMode(params.mode);
  }, [params?.mode]);

  const [identifier, setIdentifier] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [password, setPassword] = useState('');
  /** "MM / DD / YYYY"，和账号资料页一样 */
  const [birthday, setBirthday] = useState('');
  const [pickingBirthday, setPickingBirthday] = useState(false);
  const [usernameCheck, setUsernameCheck] = useState<{ username: string; status: UsernameStatus } | null>(null);
  const [error, setError] = useState<FieldError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);

  const emailRef = useRef<TextInputInstance>(null);
  const usernameRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const lastSuggestedFor = useRef('');

  const isSignup = mode === 'signup';

  // m3629：重发冷却每秒减 1
  useEffect(() => {
    if (resendSeconds === 0) return;
    const timer = setTimeout(() => setResendSeconds((s) => Math.max(s - 1, 0)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  // 用户名没手动改过：按显示名自动填候选（显示名没有可用的拉丁字母时服务端给空，就留空让用户自己填）
  useEffect(() => {
    if (!isSignup || usernameEdited) return;
    const name = fullName.trim();
    if (name === lastSuggestedFor.current) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      lastSuggestedFor.current = name;
      if (name.length === 0) {
        setUsername('');
        return;
      }
      repositories.auth
        .suggestUsernames(name)
        .then((list) => {
          if (!cancelled) setUsername(list[0] ?? '');
        })
        .catch(() => {});
    }, SUGGEST_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [fullName, isSignup, usernameEdited]);

  // 用户名可用性（结果带着查的是哪个名字，输入变了旧结果自动作废）
  useEffect(() => {
    if (!isSignup || username.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      repositories.auth
        .getUsernameStatus(username)
        .then((status) => {
          if (!cancelled) setUsernameCheck({ username, status });
        })
        .catch(() => {});
    }, STATUS_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, isSignup]);

  const usernameStatus = usernameCheck?.username === username ? usernameCheck.status : null;
  const usernameBlocked = usernameStatus != null && usernameStatus !== 'available';

  const canSubmit = isSignup
    ? fullName.trim().length > 0 &&
      username.length > 0 &&
      password.length > 0 &&
      birthday.length > 0 &&
      (!emailEnabled || email.trim().length > 0) &&
      !usernameBlocked
    : identifier.trim().length > 0 && password.length > 0;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
  };

  const handleLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const result = await repositories.auth.login({ identifier: emailEnabled ? identifier.trim() : identifier.trim().replace(/^@/, ''), password });
      if (result.ok === false) {
        // m3629：失败分类成文案（KI-64）；用户名模式下账号错误的提示不提邮箱
        setError({ field: 'form', messageKey: !emailEnabled && result.messageKey === 'auth.loginFailed' ? 'auth.loginFailedUsername' : result.messageKey });
        return;
      }
      const outcome = await completeLogin();
      if (outcome === 'desktopOnly') navigation.navigate('OpenDesktop');
    } catch {
      setError({ field: 'form', messageKey: 'errors.pleaseTryAgain' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async () => {
    const parsedEmail = emailEnabled ? parseEmailInput(email) : null;
    if (parsedEmail != null && !EMAIL_PATTERN.test(parsedEmail)) {
      setError({ field: 'email', messageKey: 'onboarding.invalidEmail' });
      return;
    }
    if (password.trim().length < PASSWORD_MIN_LENGTH) {
      setError({ field: 'password', messageKey: 'errors.passwordTooShort' });
      return;
    }
    const birthdayInput = normalizeDob(birthday);
    if (birthdayInput == null || (ageOf(birthdayInput) ?? 0) < SIGNUP_MIN_AGE) {
      setError({ field: 'birthday', messageKey: 'onboarding.entry.birthdayRejected' });
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      // 提交前再查一次：防抖的结果可能还没回来
      const status = await repositories.auth.getUsernameStatus(username);
      setUsernameCheck({ username, status });
      if (status !== 'available') return;
      const result = await repositories.auth.signUp({ email: parsedEmail, username, fullName: fullName.trim(), password, birthday: birthdayInput });
      if (result.ok === false) {
        setError({ field: result.field, messageKey: result.messageKey });
        return;
      }
      const outcome = await completeLogin({ newAccount: true });
      if (outcome === 'desktopOnly') navigation.navigate('OpenDesktop');
    } catch {
      setError({ field: 'form', messageKey: 'errors.pleaseTryAgain' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = () => {
    if (!canSubmit || submitting) return;
    if (isSignup) void handleSignup();
    else void handleLogin();
  };

  /** 密码框键盘上的完成：注册还差出生日期就接着选，其余照提交 */
  const handlePasswordDone = () => {
    if (isSignup && birthday.length === 0) {
      Keyboard.dismiss();
      setPickingBirthday(true);
    } else handleSubmit();
  };

  const handleForgotPassword = () => {
    if (isResetting) return;
    const value = identifier.trim();
    if (value.length === 0) {
      setError({ field: 'form', messageKey: 'onboarding.login.enterEmailOrUsernameFirst' });
      return;
    }
    appAlert(t('onboarding.login.resetEmailConfirmationTitle'), t('onboarding.login.resetEmailConfirmation', { email: value }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.send'),
        onPress: async () => {
          setIsResetting(true);
          const accepted = await repositories.auth.requestPasswordReset(value).catch(() => false);
          setIsResetting(false);
          if (!accepted) {
            setError({ field: 'form', messageKey: 'onboarding.login.resetEmailFailed' });
            return;
          }
          setResendSeconds(RESEND_COOLDOWN_SECONDS);
          appAlert(t('onboarding.login.checkYourEmail'), t('onboarding.login.resetLinkSent', { identifier: value }), [{ text: t('common.ok') }]);
        },
      },
    ]);
  };

  const fieldError = (field: SignupErrorField) => (error?.field === field ? <Text style={styles.note('alert')}>{t(error.messageKey)}</Text> : null);

  const usernameNote = (() => {
    if (error?.field === 'username') return { text: t(error.messageKey), tone: 'alert' as const };
    // 2026-12-13 用户定：用户 ID 注册后不能改，默认提示说清它是做什么的（以前是「之后随时可以修改」）
    if (username.length === 0 || usernameStatus == null) return { text: t('onboarding.entry.userIdHint'), tone: 'muted' as const };
    if (usernameStatus === 'available') return { text: t('onboarding.username.available', { username: `@${username}` }), tone: 'success' as const };
    if (usernameStatus === 'invalid') return { text: t('onboarding.entry.usernameRule'), tone: 'alert' as const };
    return { text: t('onboarding.username.unavailable', { username: `@${username}` }), tone: 'alert' as const };
  })();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <CustomPressable
          onPress={() => navigation.getParent()?.goBack()}
          haptics={false}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        >
          <CloseIcon size={24} color={theme.colors.textPrimary} />
        </CustomPressable>
        <CustomPressable onPress={() => openInAppBrowser(HELP_CENTER_URL)} haptics={false} hitSlop={8}>
          <Text style={styles.helpText}>{t('common.help')}</Text>
        </CustomPressable>
      </View>
      <KeyboardAwareScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bottomOffset={theme.spacing.xl}
      >
        <View style={styles.brand}>
          <Logo width={30} height={34.5} color={theme.colors.textPrimary} />
        </View>
        <OnboardingTitle title={isSignup ? t('onboarding.entry.signupTitle') : t('onboarding.login.welcomeBackTitle')} />

        <View style={styles.form}>
          {isSignup ? (
            <>
              <View style={styles.field}>
                <AuthInput
                  placeholder={t('onboarding.entry.nicknamePlaceholder')}
                  value={fullName}
                  onChangeText={(text) => {
                    setFullName(text);
                    if (error?.field === 'fullName') setError(null);
                  }}
                  maxLength={DISPLAY_NAME_MAX_LENGTH}
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  returnKeyType="next"
                  onSubmitEditing={() => (emailEnabled ? emailRef : usernameRef).current?.focus()}
                  submitBehavior="submit"
                  testID="auth.displayName"
                />
                {fieldError('fullName') ?? <Text style={styles.note('muted')}>{t('onboarding.entry.nicknameHint')}</Text>}
              </View>
              {emailEnabled ? (
                <View style={styles.field}>
                  <AuthInput
                    inputRef={emailRef}
                    placeholder={t('onboarding.emailPlaceholder')}
                    value={email}
                    onChangeText={(text) => {
                      setEmail(text);
                      if (error?.field === 'email') setError(null);
                    }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="emailAddress"
                    returnKeyType="next"
                    onSubmitEditing={() => usernameRef.current?.focus()}
                    submitBehavior="submit"
                  />
                  {fieldError('email')}
                </View>
              ) : null}
              <View style={styles.field}>
                <AuthInput
                  inputRef={usernameRef}
                  prefix="@"
                  placeholder={t('settings.username')}
                  value={username}
                  onChangeText={(text) => {
                    const next = normalizeUsernameInput(text);
                    setUsername(next);
                    // 清空了就回到自动填（同 X 注册时的用户名框）
                    setUsernameEdited(next.length > 0);
                    if (error?.field === 'username') setError(null);
                  }}
                  maxLength={USERNAME_MAX_LENGTH}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username-new"
                  textContentType="username"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  submitBehavior="submit"
                  testID="auth.username"
                />
                <Text style={styles.note(usernameNote.tone)} numberOfLines={2}>
                  {usernameNote.text}
                </Text>
              </View>
            </>
          ) : (
            <AuthInput
              placeholder={emailEnabled ? t('onboarding.login.identifierPlaceholder') : t('settings.username')}
              value={identifier}
              onChangeText={(text) => {
                setIdentifier(text);
                setError(null);
              }}
              keyboardType={emailEnabled ? 'email-address' : 'default'}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              textContentType="username"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              submitBehavior="submit"
              testID="auth.identifier"
            />
          )}
          <View style={styles.field}>
            <AuthInput
              inputRef={passwordRef}
              placeholder={t('common.password')}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (error?.field === 'password' || !isSignup) setError(null);
              }}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              textContentType={isSignup ? 'newPassword' : 'password'}
              returnKeyType="done"
              onSubmitEditing={handlePasswordDone}
              testID="auth.password"
            />
            {fieldError('password')}
          </View>
          {isSignup ? (
            <View style={styles.field}>
              <AuthInput
                placeholder={t('settings.dateOfBirth')}
                value={birthday}
                onPress={() => {
                  Keyboard.dismiss();
                  setPickingBirthday(true);
                }}
                testID="auth.birthday"
              />
              {fieldError('birthday') ?? <Text style={styles.note('muted')}>{t('onboarding.entry.birthdayHint')}</Text>}
              <DatePickerDialog
                open={pickingBirthday}
                title={t('settings.dateOfBirth')}
                value={parseDobInputDate(birthday) ?? new Date()}
                minimumDate={MIN_BIRTHDAY}
                maximumDate={new Date()}
                onCancel={() => setPickingBirthday(false)}
                onConfirm={(date) => {
                  setPickingBirthday(false);
                  setBirthday(formatDobDisplayValue(date));
                  if (error?.field === 'birthday') setError(null);
                }}
              />
            </View>
          ) : null}
          {!isSignup && emailEnabled ? (
            <View style={styles.forgotRow}>
              {resendSeconds > 0 ? (
                <Text style={styles.forgotText}>{t('onboarding.login.resendAvailableInSeconds', { seconds: resendSeconds })}</Text>
              ) : (
                <CustomPressable onPress={handleForgotPassword} haptics={false} disabled={isResetting} style={styles.forgotLink}>
                  <Text style={[styles.forgotText, styles.underline]}>{t('onboarding.login.forgotPassword')}</Text>
                  {isResetting ? <LogoSpinner size={20} tintColor={theme.colors.textTertiary} /> : null}
                </CustomPressable>
              )}
            </View>
          ) : null}
        </View>

        {error?.field === 'form' ? <Text style={[styles.note('alert'), styles.formError]}>{t(error.messageKey)}</Text> : null}
        <Button
          text={isSignup ? t('onboarding.entry.createAccount') : t('onboarding.login.signIn')}
          onPress={handleSubmit}
          fullWidth
          size="extraLarge"
          loading={submitting}
          disabled={!canSubmit || submitting}
          style={styles.submit}
          testID="auth.submit"
        />

        <View style={styles.switchRow}>
          <Text style={styles.switchText}>{isSignup ? t('onboarding.entry.haveAccount') : t('onboarding.entry.noAccount')}</Text>
          <CustomPressable onPress={() => switchMode(isSignup ? 'login' : 'signup')} haptics={false} hitSlop={8} testID="auth.switchMode">
            <Text style={styles.switchLink}>{isSignup ? t('onboarding.entry.signIn') : t('onboarding.entry.signUp')}</Text>
          </CustomPressable>
        </View>

        {isSignup ? (
          <Text style={styles.terms}>
            {t('onboarding.termsAgreement')}
            {'\n'}
            <Text style={styles.underline} accessibilityRole="link" onPress={() => openInAppBrowser(TERMS_OF_SERVICE_URL)}>
              {t('onboarding.termsOfService')}
            </Text>{' '}
            {t('onboarding.and')}{' '}
            <Text style={styles.underline} accessibilityRole="link" onPress={() => openInAppBrowser(PRIVACY_POLICY_URL)}>
              {t('onboarding.privacyPolicy')}
            </Text>
            .
          </Text>
        ) : null}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

type NoteTone = 'muted' | 'alert' | 'success';

const styles = StyleSheet.create((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.surfacePaper },
  header: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.xl,
  },
  helpText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.textPrimary,
  },
  scroll: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xl,
    paddingBottom: theme.spacing.xl,
  },
  brand: { alignItems: 'center' },
  form: {
    width: '100%',
    paddingTop: theme.spacing.xl,
    gap: theme.spacing.md,
  },
  field: { gap: theme.spacing.xs },
  note: (tone: NoteTone) => ({
    ...theme.typography.subtext2,
    paddingHorizontal: theme.spacing.xs,
    color: tone === 'alert' ? theme.colors.danger : tone === 'success' ? theme.colors.success : theme.colors.textTertiary,
  }),
  formError: { marginTop: theme.spacing.lg, textAlign: 'center' },
  forgotRow: { flexDirection: 'row', paddingHorizontal: theme.spacing.xs },
  forgotLink: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  forgotText: {
    ...theme.typography.subtext2,
    color: theme.colors.textTertiary,
  },
  underline: { textDecorationLine: 'underline' },
  submit: { marginTop: theme.spacing.lg },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.xxs,
    marginTop: theme.spacing.lg,
  },
  switchText: {
    ...theme.typography.body,
    color: theme.colors.textTertiary,
  },
  switchLink: {
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    textDecorationLine: 'underline',
  },
  terms: {
    ...theme.typography.subtext3,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    marginTop: theme.spacing.xl,
  },
}));
