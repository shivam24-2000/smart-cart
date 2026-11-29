export type LangCode = 'en' | 'hi' | 'bn' | 'mr' | 'ta' | 'te' | 'kn' | 'gu';

/** Shown in the language picker: native name first, so people can find their own script. */
export const LANGUAGES: { code: LangCode; native: string; english: string; latinScript: boolean }[] = [
  { code: 'en', native: 'English', english: 'English', latinScript: true },
  { code: 'hi', native: 'हिन्दी', english: 'Hindi', latinScript: false },
  { code: 'bn', native: 'বাংলা', english: 'Bengali', latinScript: false },
  { code: 'mr', native: 'मराठी', english: 'Marathi', latinScript: false },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil', latinScript: false },
  { code: 'te', native: 'తెలుగు', english: 'Telugu', latinScript: false },
  { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada', latinScript: false },
  { code: 'gu', native: 'ગુજરાતી', english: 'Gujarati', latinScript: false },
];

export const isLangCode = (v: unknown): v is LangCode => LANGUAGES.some((l) => l.code === v);

/** The phone's language if we support it, else English. */
export function deviceLanguage(): LangCode {
  try {
    const tag = Intl.DateTimeFormat().resolvedOptions().locale || 'en';
    const base = tag.toLowerCase().split(/[-_]/)[0];
    return isLangCode(base) ? base : 'en';
  } catch {
    return 'en';
  }
}
