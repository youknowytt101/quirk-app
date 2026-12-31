/**
 * 国家 / 地区名按界面语言显示（2026-11-23 本版加；参考版 m2782 只有英文名）。
 * 各语言名字表 countryNames.json 由 scripts/gen-country-names.mjs 用 Node 的 Intl.DisplayNames 生成（Hermes 没有这个 API）；
 * 英文和表里没有的回退 countries.ts 的英文名。
 */
import { COUNTRIES, type Country } from './countries';
import names from './countryNames.json';

const TABLE = names as Record<string, Record<string, string>>;
const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

const baseLanguage = (language: string | undefined) => (language ?? 'en').split('-')[0]!;

/** 这个国家在该语言下的名字 */
export function localizedCountryName(country: Country, language: string | undefined): string {
  return TABLE[baseLanguage(language)]?.[country.code] ?? country.name;
}

/** 国家码 → 该语言的显示名（m2780 getCountryLabel 的多语言版），查不到原样返回 */
export function getLocalizedCountryLabel(code: string, language: string | undefined): string {
  const country = BY_CODE.get(code);
  return country ? localizedCountryName(country, language) : code;
}
