/**
 * 改密码页（m3023 UpdatePasswordScreen + m3024 UpdatePasswordForm + m3026 updatePasswordSchema）。
 *
 * - 容器（SafeAreaView）：flex 1、底 colors.surfaceGroupedPage、paddingBottom / 左右 spacing.md
 * - 页头 SettingsHeader「Update password」；表单有改动时右边出现 Save
 *   （variant sheetFilled、fitContent，校验不过或保存中禁用，保存中转圈）
 * - 表单：KeyboardAwareScrollView（contentContainer paddingBottom xl、flexGrow 1），
 *   Current / New / Confirm new password 三个密码框，右侧是显示 / 隐藏切换
 * - 校验（m3026）：三项都必填（最长 100），且 newPassword === confirmPassword，
 *   不一致的错误挂在 confirmPassword 上；mode onChange
 * - 只有 confirmPassword 的错误会显示：确认框下方 row（marginTop xs、左右 xs、gap xs），
 *   16 的 AlertTriangle（colors.danger）+ typography.subtext2 alert 文案；
 *   错误 key 不是已知的四种就显示 errors.pleaseTryAgain（原 getConfirmPasswordErrorKey）
 * - 保存成功返回上一页（hook 里弹 toast「Password updated」），失败弹 error ?? toast.updatePasswordFailed
 */
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { ScreenHeader } from '../../../components/ScreenHeader';
import { Button } from '../../../components/Button';
import { SafeAreaView } from '../../../components/SafeAreaView';
import { AlertTriangle } from '../../../components/icons';
import { useToastStore } from '../../../state/toastStore';
import { HEADER_CONTENT_HEIGHT } from '../../../theme/barConstants';
import { useHideDynamicBar } from '../../../state/tabBarStore';
import { SettingsInput } from '../../../components/SettingsInput';
import { useUpdatePassword } from './useAccountSettings';
import { useScrollToTopTarget } from '../../../state/scrollToTop';
import type { ScrollableHandle } from '../../../state/tabReselect';

type FormValues = { currentPassword: string; newPassword: string; confirmPassword: string };
type FieldName = keyof FormValues;

const EMPTY_VALUES: FormValues = { currentPassword: '', newPassword: '', confirmPassword: '' };
const MAX_LENGTH = 100;

const REQUIRED_KEYS: Record<FieldName, string> = {
  currentPassword: 'errors.currentPasswordRequired',
  newPassword: 'errors.newPasswordRequired',
  confirmPassword: 'errors.confirmPasswordRequired',
};

/** m3026：返回每个字段的错误 key（没有错误不出现） */
function validate(values: FormValues): Partial<Record<FieldName, string>> {
  const errors: Partial<Record<FieldName, string>> = {};
  (Object.keys(REQUIRED_KEYS) as FieldName[]).forEach((name) => {
    const value = values[name];
    if (value.length < 1) errors[name] = REQUIRED_KEYS[name];
    else if (value.length > MAX_LENGTH) errors[name] = 'errors.pleaseTryAgain';
  });
  // zod 的 object.refine 只在各字段都通过后才跑
  if (Object.keys(errors).length === 0 && values.newPassword !== values.confirmPassword) {
    errors.confirmPassword = 'errors.passwordsDoNotMatch';
  }
  return errors;
}

/** m3024 getConfirmPasswordErrorKey */
function getConfirmPasswordErrorKey(message: string): string {
  switch (message) {
    case 'errors.currentPasswordRequired':
    case 'errors.newPasswordRequired':
    case 'errors.confirmPasswordRequired':
    case 'errors.passwordsDoNotMatch':
      return message;
    default:
      return 'errors.pleaseTryAgain';
  }
}

type Props = {
  navigation: { goBack: () => void };
};

export function UpdatePasswordScreen({ navigation }: Props) {
  // 点顶栏回顶（2026-12-19，state/scrollToTop）
  const scrollToTopRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(scrollToTopRef);
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  useHideDynamicBar();

  const { saving, updatePassword } = useUpdatePassword();
  const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
  // react-hook-form 的 onChange 模式：只更新刚改的那个字段的错误
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const isDirty = values.currentPassword !== '' || values.newPassword !== '' || values.confirmPassword !== '';
  const isValid = Object.keys(validate(values)).length === 0;

  const setField = (name: FieldName) => (text: string) => {
    const next = { ...values, [name]: text };
    setValues(next);
    if (name === 'confirmPassword') {
      setConfirmError(validate(next).confirmPassword ?? null);
    }
  };

  const onSave = async () => {
    const errors = validate(values);
    if (Object.keys(errors).length > 0) {
      setConfirmError(errors.confirmPassword ?? null);
      return;
    }
    const result = await updatePassword({
      password: values.currentPassword,
      newPassword: values.newPassword,
    });
    if (result.didSave) {
      navigation.goBack();
      return;
    }
    useToastStore.getState().showError({ text: result.error ?? t('toast.updatePasswordFailed') });
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScreenHeader
        embedded
        title={t('settings.updatePassword')}
        onBack={navigation.goBack}
        actions={
          isDirty ? <Button text={t('common.save')} variant="sheetFilled" disabled={!isValid || saving} onPress={onSave} loading={saving} fitContent /> : null
        }
      />
      <KeyboardAwareScrollView
        ref={scrollToTopRef as never}
        bottomOffset={HEADER_CONTENT_HEIGHT}
        style={styles.keyboardAvoidingView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <SettingsInput label={t('settings.currentPassword')} value={values.currentPassword} onChangeText={setField('currentPassword')} secureTextEntry />
        <SettingsInput label={t('settings.newPassword')} value={values.newPassword} onChangeText={setField('newPassword')} secureTextEntry />
        <View>
          <SettingsInput label={t('settings.confirmNewPassword')} value={values.confirmPassword} onChangeText={setField('confirmPassword')} secureTextEntry />
          {confirmError ? (
            <View style={styles.errorContainer} accessibilityRole="alert">
              <AlertTriangle size={16} color={theme.colors.danger} />
              <Text style={styles.errorText}>{t(getConfirmPasswordErrorKey(confirmError))}</Text>
            </View>
          ) : null}
        </View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surfaceGroupedPage,
    paddingBottom: theme.spacing.md,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.md,
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  content: {
    paddingBottom: theme.spacing.xl,
    flexGrow: 1,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
    gap: theme.spacing.xs,
  },
  errorText: {
    ...theme.typography.subtext2,
    color: theme.colors.danger,
  },
}));
