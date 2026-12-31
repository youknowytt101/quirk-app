/**
 * 帖子文案自动翻译的本机偏好（2026-12-22 用户要求，照 X）：默认全开。
 * - 总开关 autoTranslatePosts（设置 → 语言，和译文旁边的齿轮里）
 * - 按原文语言关 autoTranslateOff（只在齿轮里）：关了的语言默认显示原文，仍可以逐条点「显示译文」
 * 译成什么语言不单独设，跟界面语言。
 */
import { createStore } from '@quirk/core/createStore';
import { getStorage, readJson, writeJson } from '@quirk/core/storage';

import languageNames from '../languageNames.json';

const storage = getStorage('preferences');
const KEY_ENABLED = 'autoTranslatePosts';
const KEY_OFF = 'autoTranslateOff';

const useStore = createStore<{ enabled: boolean; off: string[] }>(() => ({
  enabled: storage.getBoolean(KEY_ENABLED) !== false,
  off: readJson<string[]>(storage, KEY_OFF) ?? [],
}));

export const useAutoTranslateEnabled = () => useStore((s) => s.enabled);

export function setAutoTranslateEnabled(enabled: boolean) {
  storage.set(KEY_ENABLED, enabled);
  useStore.setState({ enabled });
}

/** 这种语言的帖子要不要自动显示译文（不看总开关）；认不出语言的当开着 */
export const useLanguageAutoTranslated = (lang: string | null) => useStore((s) => lang == null || !s.off.includes(lang));

export function setLanguageAutoTranslated(lang: string, on: boolean) {
  const rest = useStore.getState().off.filter((code) => code !== lang);
  const off = on ? rest : [...rest, lang];
  writeJson(storage, KEY_OFF, off);
  useStore.setState({ off });
}

const NAMES = languageNames as Record<string, Record<string, string>>;

/** 语言在界面语言下的名字；认不出的回 null */
export const localizedLanguageName = (code: string | null, uiLanguage: string | undefined): string | null =>
  (code && (NAMES[(uiLanguage ?? 'en').split('-')[0]!] ?? NAMES.en)?.[code]) || null;
