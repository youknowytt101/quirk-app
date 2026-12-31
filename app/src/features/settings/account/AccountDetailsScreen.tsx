/**
 * 账户详情页（m2774 AccountDetailsScreen + m2775 AccountDetailsForm + m2802 createAccountDetailsSchema）。
 *
 * - 容器（SafeAreaView）：底 colors.surfaceGroupedPage、左右 spacing.md、
 *   paddingBottom = spacing.md + 底部安全区
 * - 页头 SettingsHeader「Account details」；表单有改动（isDirty）时右边出现 Save
 *   （Button size regular、variant sheetFilled、fitContent），校验不过 / 保存中 / 加载中时禁用
 * - 表单（KeyboardAvoidingView behavior padding）：Email、Password（点了进改密码页）、Phone、
 *   Date of Birth（系统日期选择）、Country（底部面板），下面 Spacer 把「Close account」顶到底部
 * - 加载中整块换成居中的大号转圈（m2183 Spinner，colors.textPrimary）
 * - 表单行为照 react-hook-form 的配置：mode onChange；资料到了以后用 values 覆盖，keepDirtyValues
 *   （用户已经改过的字段不被覆盖）
 * - 校验（m2802）：email trim 后是邮箱；password / phone 最长 100；dob 必填、能解析、
 *   在 1920-01-01 到今天之间；country 任意
 * - 保存成功（didSave）返回上一页，hook 里弹 toast「Account details updated」；
 *   失败弹 error，没有 error 文案时用 toast.updateAccountDetailsFailed
 * - 本版：远程开关 enable_email_signup 关着（只用用户名注册）时不显示 Email、Phone 两栏，也不校验 / 不回传邮箱
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { LogoSpinner } from '../../../components/LogoSpinner';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { Button } from '../../../components/Button';
import { SafeAreaView } from '../../../components/SafeAreaView';
import { repositories } from '@quirk/data';
import type { AccountDetails } from '@quirk/data/models/account';
import { isEmailSignupEnabled } from '@quirk/data/repositories/FeatureFlagRepository';
import { useAppConfigStore } from '@quirk/data/state/appConfigStore';
import { useToastStore } from '../../../state/toastStore';
import { formatDob, normalizeDob, parseDobInputDate } from '@quirk/core/dob';
import { useHideDynamicBar } from '../../../state/tabBarStore';
import { SettingsInput } from '../../../components/SettingsInput';
import { CloseAccountDialog } from './CloseAccountDialog';
import { CountryField } from './CountryField';
import { DateOfBirthField } from './DateOfBirthField';
import { useAccountDetails } from './useAccountSettings';

type FormValues = { email: string; password: string; phone: string; dob: string; country: string };
type FieldName = keyof FormValues;

const EMPTY_VALUES: FormValues = { email: '', password: '', phone: '', dob: '', country: '' };
const FIELD_NAMES: FieldName[] = ['email', 'password', 'phone', 'dob', 'country'];

const MIN_DOB = new Date(1920, 0, 1);
const MAX_TEXT_LENGTH = 100;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toFormValues(profile: AccountDetails): FormValues {
  return {
    email: profile.email ?? '',
    password: '',
    phone: profile.phoneNumber ?? '',
    dob: formatDob(profile.birthday),
    country: profile.countryCode ?? '',
  };
}

/** m2802 createAccountDetailsSchema（emailShown = false 时不校验邮箱） */
function isFormValid(values: FormValues, emailShown: boolean): boolean {
  if (emailShown && !EMAIL_PATTERN.test(values.email.trim())) return false;
  if (values.password.trim().length > MAX_TEXT_LENGTH) return false;
  if (values.phone.trim().length > MAX_TEXT_LENGTH) return false;
  const dob = parseDobInputDate(values.dob.trim());
  if (dob == null || dob < MIN_DOB || dob > new Date()) return false;
  return true;
}

type Props = {
  navigation: { goBack: () => void; navigate: (route: string, params?: object) => void };
  route: { params?: { openDobPicker?: boolean } };
};

export function AccountDetailsScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  useHideDynamicBar();

  const { profile, loading, saving, saveAccountDetails } = useAccountDetails();
  useAppConfigStore((s) => s.flags);
  const emailShown = isEmailSignupEnabled(repositories.flags);

  const [defaults, setDefaults] = useState<FormValues>(EMPTY_VALUES);
  const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;

  // values 跟着资料走，keepDirtyValues：已经改过的字段保留
  useEffect(() => {
    if (profile == null) return;
    const next = toFormValues(profile);
    setValues((current) => {
      const merged = { ...next };
      FIELD_NAMES.forEach((name) => {
        if (current[name] !== defaultsRef.current[name]) merged[name] = current[name];
      });
      return merged;
    });
    setDefaults(next);
  }, [profile]);

  const isDirty = FIELD_NAMES.some((name) => values[name] !== defaults[name]);
  const isValid = useMemo(() => isFormValid(values, emailShown), [values, emailShown]);

  const setField = (name: FieldName) => (text: string) => setValues((current) => ({ ...current, [name]: text }));

  const onSave = async () => {
    if (!isFormValid(values, emailShown)) return;
    const result = await saveAccountDetails({
      email: emailShown ? values.email.trim() : null,
      birthday: normalizeDob(values.dob),
      countryCode: values.country.trim() || null,
    });
    if (result.didSave) {
      navigation.goBack();
      return;
    }
    useToastStore.getState().showError({ text: result.error ?? t('toast.updateAccountDetailsFailed') });
  };

  return (
    <SafeAreaView style={[styles.container, { paddingBottom: theme.spacing.md + insets.bottom }]}>
      <ScreenHeader
        embedded
        title={t('settings.accountDetails')}
        onBack={navigation.goBack}
        actions={
          isDirty ? (
            <Button
              text={t('common.save')}
              size="regular"
              variant="sheetFilled"
              loading={saving}
              disabled={!isValid || saving || loading}
              onPress={onSave}
              fitContent
            />
          ) : null
        }
      />

      {loading ? (
        <View style={styles.loaderContainer}>
          <LogoSpinner size={24} tintColor={theme.colors.textPrimary} />
        </View>
      ) : (
        <KeyboardAvoidingView behavior="padding" style={styles.keyboardAvoidingView}>
          {emailShown ? (
            <SettingsInput
              label={t('common.email')}
              placeholder={t('settings.usernamePlaceholder')}
              value={values.email}
              onChangeText={setField('email')}
              keyboardType="email-address"
            />
          ) : null}
          <SettingsInput
            label={t('common.password')}
            placeholder={t('settings.passwordPlaceholder')}
            secureTextEntry
            value={values.password}
            onPress={() => navigation.navigate('UpdatePassword')}
          />
          {/* 参考版这一栏只绑了 value，没有 onChangeText：手机号要走单独的验证流程，这里不能直接改 */}
          {emailShown ? <SettingsInput label={t('settings.phone')} value={values.phone} /> : null}
          <DateOfBirthField
            label={t('settings.dateOfBirth')}
            value={values.dob}
            onChange={setField('dob')}
            openOnMount={route.params?.openDobPicker === true}
          />
          <CountryField label={t('settings.country')} placeholder={t('settings.countryPlaceholder')} value={values.country} onChange={setField('country')} />
          {/* m2776 Spacer */}
          <View style={styles.spacer} />
          <CloseAccountDialog />
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    backgroundColor: theme.colors.surfaceGroupedPage,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.md,
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  loaderContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spacer: {
    flex: 1,
  },
}));
