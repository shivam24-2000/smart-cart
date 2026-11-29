/**
 * Tiny i18n layer. The English text is the key: tr('Your cart') looks it up in the
 * current language's dictionary and falls back to English, so nothing ever shows a
 * raw key. Placeholders use {name}, e.g. tr("Hi {name}", { name }).
 * `npm run i18n:check` lists strings missing from any language.
 */
import { useUserStore } from '../store/user';
import { LANGUAGES, type LangCode } from './languages';
import bn from './locales/bn.json';
import gu from './locales/gu.json';
import hi from './locales/hi.json';
import kn from './locales/kn.json';
import mr from './locales/mr.json';
import ta from './locales/ta.json';
import te from './locales/te.json';

export type Dictionary = Record<string, string>;

const DICTS: Partial<Record<LangCode, Dictionary>> = { hi, bn, mr, ta, te, kn, gu };

type Vars = Record<string, string | number>;

function format(s: string, vars?: Vars) {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

/** Translate for the current language (works outside React, e.g. in toasts). */
export function tr(text: string, vars?: Vars): string {
  const lang = useUserStore.getState().language;
  return format((lang !== 'en' && DICTS[lang]?.[text]) || text, vars);
}

/** Singular/plural: trn(n, '{count} item', '{count} items'). */
export function trn(count: number, one: string, other: string, vars?: Vars): string {
  return tr(count === 1 ? one : other, { count, ...vars });
}

/** Re-render a component when the language changes. */
export function useLanguageRerender() {
  useUserStore((s) => s.language);
}

export const useLanguage = () => useUserStore((s) => s.language);
export const usesLatinScript = (lang: LangCode) => LANGUAGES.find((l) => l.code === lang)?.latinScript ?? true;
