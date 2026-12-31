/**
 * 语言页（m2966 LanguageList）。
 * 排版用设置类共用的分组列表（components/SettingsGroup）：当前语言一组、自动翻译一组、其他语言一组，选中的那行右边打勾。
 * - 【本版 2026-12-22】当前语言下面一行「自动翻译帖子」总开关（@quirk/data/state/translationPrefs，和译文旁边齿轮里的是同一个）
 */
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { SettingsGroup, SettingsGroupTitle, SettingsNote, SettingsRow } from '../../components/SettingsGroup';
import { ScreenHeader } from '../../components/ScreenHeader';
import { setAutoTranslateEnabled, useAutoTranslateEnabled } from '@quirk/data/state/translationPrefs';
import { changeLanguage, type Language } from '@quirk/i18n';
import { TranslationSwitchRow } from '../shared/timeline/PostTranslation';
import { useHideDynamicBar } from '../../state/tabBarStore';
import { useToastStore } from '../../state/toastStore';
import { CheckIcon } from '../../components/icons/SvgIcons';
import { useScrollToTopTarget } from '../../state/scrollToTop';
import type { ScrollableHandle } from '../../state/tabReselect';

/** 设计参考 里的顺序 */
export const LANGUAGES: { code: Language; native: string; english: string }[] = [
  { code: 'en', native: 'English', english: 'English' },
  { code: 'ja', native: '日本語', english: 'Japanese' },
  { code: 'ko', native: '한국어', english: 'Korean' },
  { code: 'es', native: 'Español', english: 'Spanish' },
  { code: 'pt', native: 'Português', english: 'Portuguese' },
  { code: 'fr', native: 'Français', english: 'French' },
  { code: 'de', native: 'Deutsch', english: 'German' },
  { code: 'it', native: 'Italiano', english: 'Italian' },
  { code: 'nl', native: 'Nederlands', english: 'Dutch' },
  { code: 'vi', native: 'Tiếng Việt', english: 'Vietnamese' },
  { code: 'zh', native: '中文', english: 'Chinese' },
];

/**
 * m3013 设置页语言行状态：getSupportedLanguageByCode(resolveSupportedLanguage(i18n.resolvedLanguage ?? i18n.language))
 * .nativeLabel；不支持的语言回退到第一项（English）
 */
export function getLanguageNativeLabel(language: string | undefined) {
  const code = language?.split('-')[0];
  return (LANGUAGES.find((lang) => lang.code === code) ?? LANGUAGES[0]).native;
}

export function LanguageScreen({ navigation }: { navigation: { goBack: () => void } }) {
  // 点顶栏回顶（2026-12-19，state/scrollToTop）
  const scrollToTopRef = useRef<ScrollableHandle | null>(null);
  useScrollToTopTarget(scrollToTopRef);
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  // m2056 isBarHidden：LANGUAGE 在隐藏路由集合里，进语言页底部动态栏收起
  useHideDynamicBar();

  const autoTranslate = useAutoTranslateEnabled();
  const [selected, setSelected] = useState<string>(i18n.language?.split('-')[0] ?? 'en');
  const current = LANGUAGES.find((lang) => lang.code === selected) ?? LANGUAGES[0];
  const others = LANGUAGES.filter((lang) => lang.code !== current.code);

  const select = (code: Language) => {
    const previous = selected;
    setSelected(code);
    // 网页版要先下这种语言的文案，没下到就退回原来选的
    changeLanguage(code).catch(() => {
      setSelected(previous);
      useToastStore.getState().showError({ text: t('errors.pleaseTryAgain') });
    });
  };

  const renderRow = (lang: (typeof LANGUAGES)[number], showEnglish: boolean) => (
    <SettingsRow
      key={lang.code}
      title={lang.native}
      subtitle={showEnglish ? lang.english : null}
      accessibilityLabel={showEnglish ? `${lang.native}, ${lang.english}` : lang.native}
      selected={lang.code === selected}
      showChevron={false}
      right={lang.code === selected ? <CheckIcon size={20} color={theme.colors.textPrimary} /> : null}
      onPress={() => select(lang.code)}
    />
  );

  return (
    <View style={styles.screen}>
      <ScreenHeader transparent title={t('settings.language')} onBack={navigation.goBack} />
      <ScrollView ref={scrollToTopRef as never} style={styles.scrollView} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
        <SettingsGroup>{renderRow(current, false)}</SettingsGroup>

        <SettingsGroup style={styles.translateCard}>
          <TranslationSwitchRow label={t('postTranslation.auto')} value={autoTranslate} onChange={setAutoTranslateEnabled} />
        </SettingsGroup>
        <SettingsNote>{t('postTranslation.autoHint')}</SettingsNote>

        <SettingsGroupTitle title={t('settings.other')} />
        <SettingsGroup>{others.map((lang) => renderRow(lang, true))}</SettingsGroup>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.surfaceGroupedPage,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    marginTop: theme.spacing.xl,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.md,
  },
  translateCard: { marginTop: theme.spacing.xl },
}));
