/*
 * English / Romanian / Russian switch. English is the source everywhere; Romanian and
 * Russian come from ro-content.json / ru-content.json (all plan, place and tip texts,
 * keyed by the English text) and from t('English', 'Română', 'Русский') for the
 * interface. Anything without a translation stays English.
 */
import RO from './ro-content.json';
import RU from './ru-content.json';

export type Lang = 'en' | 'ro' | 'ru';
export const LANGS: Lang[] = ['en', 'ro', 'ru'];
const KEY = 'taiwan-lang';

function load(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'ro' || v === 'ru' ? v : 'en';
  } catch {
    return 'en';
  }
}

export let lang: Lang = load();

export function setLang(l: Lang) {
  lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* private mode: the choice just isn't remembered */
  }
  document.documentElement.lang = l;
}
document.documentElement.lang = lang;

const dicts: Record<Lang, Record<string, string>> = {
  en: {},
  ro: RO as Record<string, string>,
  ru: RU as Record<string, string>,
};
/** Translate a content string (plan, places, tips…) */
export const tr = (s: string) => dicts[lang][s] ?? s;
/** Interface text: English, Romanian and Russian side by side */
export const t = (en: string, roText: string, ruText?: string) =>
  lang === 'ro' ? roText : lang === 'ru' ? (ruText ?? en) : en;
export const locale = () => (lang === 'ro' ? 'ro-RO' : lang === 'ru' ? 'ru-RU' : 'en-GB');
