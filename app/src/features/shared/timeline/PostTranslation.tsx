/**
 * 帖子文案的自动翻译（本版自有，2026-12-22 用户要求，照 X 信息流）：时间线卡片和帖子页共用。
 * - usePostTranslation：这条现在显示译文还是原文。默认看偏好（总开关、这种语言关没关），逐条点过「显示原文 / 显示译文」的以点的为准，
 *   时间线和帖子页一起变，重开 App 作废
 * - TranslationLine：文案上面一行小字（位置照 X，2026-12-22 用户定）「译自英语 · 显示原文」+ 齿轮；没有译文的帖子不画
 * - TranslationSheetHost：齿轮打开的面板（总开关、只关这种语言）。挂在有帖子的页面上，只有聚焦的那页弹
 */
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { createStore } from '@quirk/core/createStore';
import type { TimelineCard } from '@quirk/data/models/timeline';
import { useAwaitTranslation } from '@quirk/data/queries/timelineCards';
import {
  localizedLanguageName,
  setAutoTranslateEnabled,
  setLanguageAutoTranslated,
  useAutoTranslateEnabled,
  useLanguageAutoTranslated,
} from '@quirk/data/state/translationPrefs';
import { AppSwitch } from '../../../components/AppSwitch';
import { SettingsRow } from '../../../components/SettingsGroup';
import { CustomPressable } from '../../../components/CustomPressable';
import { SheetFrame } from '../../../components/SheetMenu';
import { GearIcon } from '../../../components/icons/SvgIcons';

const GEAR_ICON = 16;
/** 两个按钮挨着，左右不重叠；下面紧接着文案，往下少伸一点 */
const HIT_SLOP = { top: 6, bottom: 4, left: 4, right: 4 };

type SheetTarget = { sourceLang: string | null };
const useTranslationStore = createStore<{ picked: Record<string, boolean>; sheet: SheetTarget | null }>(() => ({ picked: {}, sheet: null }));

export type ShownTranslation = {
  /** 还在翻：先画原文，那一行写「正在翻译」（好了换成译文，行高不变，版面不跳） */
  pending: boolean;
  /** 要显示的译文；null = 显示原文 */
  text: string | null;
  sourceLang: string | null;
  toggle: () => void;
};

/** 不用翻的回 null */
export function usePostTranslation(card: TimelineCard | null | undefined): ShownTranslation | null {
  const translation = card?.translation ?? null;
  const sourceLang = translation?.sourceLang ?? null;
  const enabled = useAutoTranslateEnabled();
  const languageOn = useLanguageAutoTranslated(sourceLang);
  const id = card?.id ?? '';
  const picked = useTranslationStore((s) => s.picked[id]);
  const pending = translation == null && card?.translationPending === true && enabled;
  useAwaitTranslation(id, pending);
  if (pending) return { pending, text: null, sourceLang: null, toggle: () => {} };
  if (translation == null) return null;
  const shown = picked ?? (enabled && languageOn);
  return {
    pending: false,
    text: shown ? translation.text : null,
    sourceLang,
    toggle: () => useTranslationStore.setState({ picked: { ...useTranslationStore.getState().picked, [id]: !shown } }),
  };
}

export function TranslationLine({ translation }: { translation: ShownTranslation }) {
  const { t, i18n } = useTranslation();
  const { theme } = useUnistyles();
  const { pending, text, sourceLang, toggle } = translation;
  const language = localizedLanguageName(sourceLang, i18n.language);
  const from = text == null ? null : language ? t('postTranslation.from', { language }) : t('postTranslation.translated');
  if (pending) {
    return (
      <View style={styles.line} testID="post.translation.pending">
        <Text style={styles.from}>{t('postTranslation.translating')}</Text>
      </View>
    );
  }
  const openSheet = () => useTranslationStore.setState({ sheet: { sourceLang } });
  // 按钮都带 onLongPress：不往外传成整条卡片的长按（开收藏面板），同「…」
  return (
    <View style={styles.line} testID="post.translation">
      {from ? (
        <Text style={styles.from} numberOfLines={1} accessibilityLabel={from}>
          {from} ·
        </Text>
      ) : null}
      <CustomPressable testID="post.translation.toggle" accessibilityRole="button" haptics={false} hitSlop={HIT_SLOP} onPress={toggle} onLongPress={toggle}>
        <Text style={styles.action} numberOfLines={1}>
          {t(text == null ? 'postTranslation.showTranslation' : 'postTranslation.showOriginal')}
        </Text>
      </CustomPressable>
      <CustomPressable
        testID="post.translation.settings"
        accessibilityRole="button"
        accessibilityLabel={t('postTranslation.settings')}
        haptics={false}
        hitSlop={HIT_SLOP}
        style={styles.gear}
        onPress={openSheet}
        onLongPress={openSheet}
      >
        <GearIcon size={GEAR_ICON} color={theme.colors.textTertiary} />
      </CustomPressable>
    </View>
  );
}

export function TranslationSwitchRow({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <SettingsRow
      title={label}
      disabled={disabled}
      right={<AppSwitch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={onChange} />}
    />
  );
}

export function TranslationSheetHost() {
  const { t, i18n } = useTranslation();
  const isFocused = useIsFocused();
  const target = useTranslationStore((s) => (isFocused ? s.sheet : null));
  const close = () => useTranslationStore.setState({ sheet: null });
  // 开着面板时跳走了：清掉，回来不自己再弹
  useEffect(() => {
    if (isFocused) return close;
  }, [isFocused]);
  // 收起的动画里还要画着
  const shownRef = useRef<SheetTarget | null>(null);
  if (target != null) shownRef.current = target;
  const sourceLang = (target ?? shownRef.current)?.sourceLang ?? null;
  const enabled = useAutoTranslateEnabled();
  const languageOn = useLanguageAutoTranslated(sourceLang);
  const language = localizedLanguageName(sourceLang, i18n.language);
  return (
    <SheetFrame visible={target != null} onClose={close} title={t('postTranslation.settings')}>
      <TranslationSwitchRow label={t('postTranslation.auto')} value={enabled} onChange={setAutoTranslateEnabled} />
      {sourceLang != null && language ? (
        <TranslationSwitchRow
          label={t('postTranslation.autoLanguage', { language })}
          value={enabled && languageOn}
          disabled={!enabled}
          onChange={(on) => setLanguageAutoTranslated(sourceLang, on)}
        />
      ) : null}
    </SheetFrame>
  );
}

const styles = StyleSheet.create((theme) => ({
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.iconGap, minHeight: 20, marginTop: theme.spacing.xxxs },
  from: { ...theme.typography.subtext2, color: theme.colors.textTertiary, flexShrink: 1 },
  action: { ...theme.typography.subtext2, color: theme.colors.textLink },
  gear: { paddingHorizontal: theme.spacing.iconGap },
}));
