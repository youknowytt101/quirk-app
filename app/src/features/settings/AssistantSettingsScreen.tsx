/**
 * 【本版新增，2026-12-17】设置 →「AI 助手」：填自己的 OpenAI 兼容接口（方案 docs/ASSISTANT_PLAN.md 第 2 节「接口配置从哪来」）。
 * 用自己的接口不占平台每日次数。页面骨架同改密码页（SettingsHeader + SettingsInput + 右上角保存）。
 * - 开关「使用我自己的 API」；地址（https）、API Key（存过的显示「已保存 ••••末四位」，留空 = 不改）、对话模型、识图模型（可空）、接口风格（OpenAI / DeepSeek）
 * - 「测试连接」：服务端调一次 {地址}/models；「删除我的 API」
 * - 改了地址必须重新填 Key（服务端 ASSISTANT_KEY_REQUIRED：Key 只发给保存它时的地址）
 * - 服务端没配加密密钥时整页提示暂不可用（AssistantStatus.ownProviderSupported）
 * - 最上面一行「操作权限」进 AssistantPermissionsScreen（2026-12-17，AI 在应用里替你做事前要不要先问，docs/ASSISTANT_PLAN.md 9.10）
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { StyleSheet } from 'react-native-unistyles';

import { AppSwitch } from '../../components/AppSwitch';
import { SettingsGroup, SettingsRow } from '../../components/SettingsGroup';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Segments } from '../../components/Segments';
import { appAlert } from '../../components/AppAlert';
import { Button } from '../../components/Button';
import { SafeAreaView } from '../../components/SafeAreaView';
import {
  fetchAssistantProvider,
  fetchAssistantStatus,
  removeAssistantProvider,
  saveAssistantProvider,
  testAssistantProvider,
  type AssistantProviderSettings,
} from '@quirk/data/queries/assistantQueries';
import { refreshAssistantStatus } from '@quirk/data/state/assistantStore';
import { toAppError } from '@quirk/data/appError';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { useToastStore } from '../../state/toastStore';
import { HEADER_CONTENT_HEIGHT } from '../../theme/barConstants';
import { SettingsInput } from '../../components/SettingsInput';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';

type Form = { enabled: boolean; baseUrl: string; apiKey: string; chatModel: string; visionModel: string; imageModel: string; dialect: 'OPENAI' | 'DEEPSEEK' };

const EMPTY: Form = { enabled: true, baseUrl: '', apiKey: '', chatModel: '', visionModel: '', imageModel: '', dialect: 'OPENAI' };

const formOf = (s: AssistantProviderSettings | null): Form =>
  s
    ? {
        enabled: s.enabled,
        baseUrl: s.baseUrl,
        apiKey: '',
        chatModel: s.chatModel,
        visionModel: s.visionModel ?? '',
        imageModel: s.imageModel ?? '',
        dialect: s.dialect,
      }
    : EMPTY;

/** 失败代码 → 文案 key */
function errorKey(code: string | null | undefined): string {
  switch (code) {
    case 'ASSISTANT_URL_NOT_ALLOWED':
      return 'assistantSettings.errorUrl';
    case 'ASSISTANT_KEY_REQUIRED':
      return 'assistantSettings.errorKeyRequired';
    case 'UPSTREAM_AUTH':
      return 'assistant.errorUpstreamAuth';
    case 'UPSTREAM_UNREACHABLE':
    case 'UPSTREAM_TIMEOUT':
      return 'assistantSettings.errorUnreachable';
    case 'UPSTREAM_BAD_REQUEST':
      return 'assistantSettings.errorBadRequest';
    default:
      return 'errors.pleaseTryAgain';
  }
}

export function AssistantSettingsScreen({ navigation }: { navigation: { goBack: () => void; navigate: (route: 'AssistantPermissions') => void } }) {
  // 点顶栏回顶（2026-12-19，state/scrollToTop）
  const scrollToTopRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(scrollToTopRef);
  const { t } = useTranslation();
  useHideDynamicBar();
  const [saved, setSaved] = useState<AssistantProviderSettings | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  /** 读现有设置失败：不放出表单（不然空表单一存就把服务端已有的设置覆盖了） */
  const [loadFailed, setLoadFailed] = useState(false);
  const [supported, setSupported] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  // 只在进页面时读一次（换语言不重读，免得冲掉没保存的输入）
  useEffect(() => {
    void Promise.all([fetchAssistantProvider(), fetchAssistantStatus()])
      .then(([provider, status]) => {
        setSaved(provider);
        setForm(formOf(provider));
        setSupported(status.ownProviderSupported);
      })
      .catch(() => setLoadFailed(true))
      .finally(() => setLoaded(true));
  }, []);

  const set =
    <K extends keyof Form>(key: K) =>
    (value: Form[K]) =>
      setForm((f) => ({ ...f, [key]: value }));
  const dirty = JSON.stringify(form) !== JSON.stringify(formOf(saved));
  const urlChanged = saved != null && form.baseUrl.trim().replace(/\/+$/, '') !== saved.baseUrl;
  const keyNeeded = saved == null || urlChanged;
  const valid = form.baseUrl.trim().length > 0 && form.chatModel.trim().length > 0 && (!keyNeeded || form.apiKey.trim().length > 0);

  const codeOf = (e: unknown) => toAppError(e).detail ?? null;

  const onSave = async () => {
    setSaving(true);
    try {
      const next = await saveAssistantProvider({
        enabled: form.enabled,
        baseUrl: form.baseUrl.trim(),
        apiKey: form.apiKey.trim() || null,
        chatModel: form.chatModel.trim(),
        visionModel: form.visionModel.trim() || null,
        imageModel: form.imageModel.trim() || null,
        dialect: form.dialect,
      });
      setSaved(next);
      setForm(formOf(next));
      void refreshAssistantStatus();
      useToastStore.getState().showInfo({ text: t('assistantSettings.saved') });
    } catch (e) {
      useToastStore.getState().showError({ text: t(errorKey(codeOf(e))) });
    } finally {
      setSaving(false);
    }
  };

  const onTest = async () => {
    setTesting(true);
    try {
      const code = await testAssistantProvider({ baseUrl: form.baseUrl.trim(), apiKey: form.apiKey.trim() || null });
      if (code == null) useToastStore.getState().showInfo({ text: t('assistantSettings.testOk') });
      else useToastStore.getState().showError({ text: t(errorKey(code)) });
    } catch {
      useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
    } finally {
      setTesting(false);
    }
  };

  const onRemove = () =>
    appAlert(t('assistantSettings.removeConfirm'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('assistantSettings.remove'),
        style: 'destructive',
        onPress: () => {
          removeAssistantProvider().then(
            () => {
              setSaved(null);
              setForm(EMPTY);
              void refreshAssistantStatus();
            },
            () => useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') }),
          );
        },
      },
    ]);

  return (
    <SafeAreaView style={styles.container}>
      <ScreenHeader
        embedded
        title={t('assistantSettings.title')}
        onBack={navigation.goBack}
        actions={
          supported && !loadFailed && dirty ? (
            <Button text={t('common.save')} variant="sheetFilled" disabled={!valid || saving} onPress={onSave} loading={saving} fitContent />
          ) : null
        }
      />
      <KeyboardAwareScrollView
        ref={scrollToTopRef as never}
        bottomOffset={HEADER_CONTENT_HEIGHT}
        style={styles.flex}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <SettingsGroup>
          <SettingsRow
            title={t('assistantPermissions.title')}
            subtitle={t('assistantPermissions.entryHint')}
            onPress={() => navigation.navigate('AssistantPermissions')}
          />
        </SettingsGroup>
        <Text style={styles.intro}>{t('assistantSettings.intro')}</Text>
        {!loaded ? null : loadFailed ? (
          <Text style={styles.note}>{t('errors.pleaseTryAgain')}</Text>
        ) : !supported ? (
          <Text style={styles.note}>{t('assistantSettings.unsupported')}</Text>
        ) : (
          <>
            <SettingsGroup>
              <SettingsRow
                title={t('assistantSettings.useOwn')}
                right={<AppSwitch accessibilityLabel={t('assistantSettings.useOwn')} value={form.enabled} onValueChange={set('enabled')} />}
              />
            </SettingsGroup>
            <SettingsInput
              label={t('assistantSettings.baseUrl')}
              value={form.baseUrl}
              onChangeText={set('baseUrl')}
              placeholder="https://api.example.com/v1"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            <SettingsInput
              label={t('assistantSettings.apiKey')}
              value={form.apiKey}
              onChangeText={set('apiKey')}
              placeholder={saved && !urlChanged ? t('assistantSettings.apiKeySaved', { hint: saved.apiKeyHint }) : 'sk-…'}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            {urlChanged ? <Text style={styles.note}>{t('assistantSettings.errorKeyRequired')}</Text> : null}
            <SettingsInput
              label={t('assistantSettings.chatModel')}
              value={form.chatModel}
              onChangeText={set('chatModel')}
              placeholder="gpt-4o-mini"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <SettingsInput
              label={t('assistantSettings.visionModel')}
              value={form.visionModel}
              onChangeText={set('visionModel')}
              placeholder={t('assistantSettings.visionModelHint')}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <SettingsInput
              label={t('assistantSettings.imageModel')}
              value={form.imageModel}
              onChangeText={set('imageModel')}
              placeholder={t('assistantSettings.imageModelHint')}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Text style={styles.groupLabel}>{t('assistantSettings.dialect')}</Text>
            <Segments
              value={form.dialect}
              options={[
                { value: 'OPENAI', label: 'OpenAI' },
                { value: 'DEEPSEEK', label: 'DeepSeek' },
              ]}
              onChange={set('dialect')}
            />
            <Text style={styles.note}>{t('assistantSettings.dialectHint')}</Text>
            <View style={styles.buttons}>
              <Button
                text={t('assistantSettings.test')}
                variant="secondary"
                loading={testing}
                disabled={testing || form.baseUrl.trim().length === 0 || (keyNeeded && form.apiKey.trim().length === 0)}
                onPress={onTest}
              />
              {saved ? <Button text={t('assistantSettings.remove')} variant="destructive" onPress={onRemove} /> : null}
            </View>
          </>
        )}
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
  flex: { flex: 1 },
  content: { gap: theme.spacing.md, paddingTop: theme.spacing.md, paddingBottom: theme.spacing.xl },
  intro: { ...theme.typography.subtext1, color: theme.colors.textSecondary },
  note: { ...theme.typography.subtext2, color: theme.colors.textTertiary },
  groupLabel: { ...theme.typography.subtext1Medium, color: theme.colors.textPrimary },
  buttons: { gap: theme.spacing.sm, paddingTop: theme.spacing.sm },
}));
