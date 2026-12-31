/** 11 种语言的文案。原生全打进包里；网页版只下正在用的那种（locales.web.ts） */
import de from './locales/de.json';
import en from './locales/en.json';
import es from './locales/es.json';
import fr from './locales/fr.json';
import it from './locales/it.json';
import ja from './locales/ja.json';
import ko from './locales/ko.json';
import nl from './locales/nl.json';
import pt from './locales/pt.json';
import vi from './locales/vi.json';
import zh from './locales/zh.json';

const locales = { de, en, es, fr, it, ja, ko, nl, pt, vi, zh };

export type Language = keyof typeof locales;
export type Messages = object;

export const SUPPORTED_LANGUAGES = Object.keys(locales) as Language[];
/** 不用等就有的文案 */
export const bundledMessages: Partial<Record<Language, Messages>> = locales;
export const loadMessages = async (language: Language): Promise<Messages> => locales[language];
