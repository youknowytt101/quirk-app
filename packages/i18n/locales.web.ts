/** 网页版：一种语言一个代码块，只下正在用的那种（11 种合起来约 900 KB，占原来主包的八分之一）。接口同 locales.ts */
import type { Language, Messages } from './locales';

const loaders: Record<Language, () => Promise<{ default: Messages }>> = {
  de: () => import('./locales/de.json'),
  en: () => import('./locales/en.json'),
  es: () => import('./locales/es.json'),
  fr: () => import('./locales/fr.json'),
  it: () => import('./locales/it.json'),
  ja: () => import('./locales/ja.json'),
  ko: () => import('./locales/ko.json'),
  nl: () => import('./locales/nl.json'),
  pt: () => import('./locales/pt.json'),
  vi: () => import('./locales/vi.json'),
  zh: () => import('./locales/zh.json'),
};

export type { Language, Messages };
export const SUPPORTED_LANGUAGES = Object.keys(loaders) as Language[];
export const bundledMessages: Partial<Record<Language, Messages>> = {};

const RETRIES = 3;

export async function loadMessages(language: Language, attempt = 1): Promise<Messages> {
  try {
    const loaded = await loaders[language]();
    return loaded.default ?? loaded;
  } catch (error) {
    if (attempt >= RETRIES) throw error;
    await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    return loadMessages(language, attempt + 1);
  }
}
