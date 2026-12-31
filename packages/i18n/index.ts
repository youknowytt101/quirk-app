/**
 * 多语言。文案按语言一个 JSON（locales/），以 en 为准，各语言的键由 `npm run check:i18n` 核对，所以不靠回退语言补缺。
 * 原生包里自带全部语言；网页版按需下（locales.web.ts），第一次渲染前要等 messagesReady（app/src/platform/startApp.web.tsx）。
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { getStorage } from '@quirk/core/storage';

import { bundledMessages, loadMessages, SUPPORTED_LANGUAGES, type Language } from './locales';

export { SUPPORTED_LANGUAGES, type Language } from './locales';

/** m643 preferences 实例的 preferredLanguage 键；语言页选了就存 */
const languageStorage = getStorage('preferences');
const KEY_LANGUAGE = 'preferredLanguage';
const NAMESPACE = 'translation';

const isSupported = (code: string | undefined): code is Language => (SUPPORTED_LANGUAGES as string[]).includes(code ?? '');

/** 启动语言：在语言页选过就用它；没选过一律中文（2026-11-21 用户要求默认中文，不跟随系统语言） */
function startLanguage(): Language {
  const stored = languageStorage.getString(KEY_LANGUAGE);
  return isSupported(stored) ? stored : 'zh';
}

void i18n.use(initReactI18next).init({
  resources: Object.fromEntries(Object.entries(bundledMessages).map(([language, messages]) => [language, { [NAMESPACE]: messages }])),
  lng: startLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
  // m1626 i18next 默认配置：空字符串文案按空串返回（如 activity.*Trailing 在英文里是空串），新版 i18next 默认值已改
  returnEmptyString: true,
});

async function ensureMessages(language: Language) {
  if (!i18n.hasResourceBundle(language, NAMESPACE)) i18n.addResourceBundle(language, NAMESPACE, await loadMessages(language));
}

/** 启动语言的文案到了；原生一开始就有 */
export const messagesReady = ensureMessages(startLanguage());

/** 换界面语言并记住。文案没下到（断网）会 reject，界面保持原来的语言 */
export async function changeLanguage(language: Language) {
  await ensureMessages(language);
  await i18n.changeLanguage(language);
  languageStorage.set(KEY_LANGUAGE, language);
}

export default i18n;
