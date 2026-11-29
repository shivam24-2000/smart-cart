import { StyleSheet, useColorScheme } from 'react-native';
import { useUserStore } from './store/user';

export interface Theme {
  dark: boolean;
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  primary: string;      // savings / primary action
  onPrimary: string;
  primarySoft: string;
  accent: string;       // warm highlight (deals, badges)
  accentSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  overlay: string;
  ink: string;          // near-black surfaces (cart bar, chips)
  onInk: string;
  heroFrom: string;     // header gradient
  heroTo: string;
  shadow: string;
}

const light: Theme = {
  dark: false,
  bg: '#F4F6F3',
  surface: '#FFFFFF',
  surfaceAlt: '#F0F3EF',
  border: '#E4E9E3',
  text: '#0F1A14',
  textMuted: '#55635A',
  textSubtle: '#8B978F',
  primary: '#0B8A55',
  onPrimary: '#FFFFFF',
  primarySoft: '#E3F4EA',
  accent: '#FF7A1A',
  accentSoft: '#FFF0E3',
  warning: '#9A5B00',
  warningSoft: '#FFF3DB',
  danger: '#D2392B',
  overlay: 'rgba(15,26,20,0.45)',
  ink: '#0F1A14',
  onInk: '#FFFFFF',
  heroFrom: '#0A7A4B',
  heroTo: '#13A86A',
  shadow: '#0F2A1C',
};

const dark: Theme = {
  dark: true,
  bg: '#0A0F0C',
  surface: '#141B17',
  surfaceAlt: '#1C2520',
  border: '#26312B',
  text: '#F1F5F2',
  textMuted: '#A3B0A8',
  textSubtle: '#6F7D75',
  primary: '#3DD68C',
  onPrimary: '#03261A',
  primarySoft: 'rgba(61,214,140,0.13)',
  accent: '#FF9447',
  accentSoft: 'rgba(255,148,71,0.14)',
  warning: '#F2B544',
  warningSoft: 'rgba(242,181,68,0.14)',
  danger: '#F2685A',
  overlay: 'rgba(0,0,0,0.65)',
  ink: '#EAF3EE',
  onInk: '#0A0F0C',
  heroFrom: '#0B3D27',
  heroTo: '#0F5C3A',
  shadow: '#000000',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const font = {
  display: { fontSize: 28, fontWeight: '800' as const, letterSpacing: -0.6, lineHeight: 34 },
  title: { fontSize: 24, fontWeight: '800' as const, letterSpacing: -0.5 },
  h2: { fontSize: 18, fontWeight: '700' as const, letterSpacing: -0.2 },
  h3: { fontSize: 16, fontWeight: '700' as const },
  body: { fontSize: 15, fontWeight: '500' as const },
  small: { fontSize: 13, fontWeight: '500' as const },
  tiny: { fontSize: 11, fontWeight: '600' as const },
};

/** Plus Jakarta Sans files, keyed by weight (custom fonts need one family per weight). */
export const FONT_FAMILY: Record<string, string> = {
  '400': 'PlusJakartaSans_400Regular',
  '500': 'PlusJakartaSans_500Medium',
  '600': 'PlusJakartaSans_600SemiBold',
  '700': 'PlusJakartaSans_700Bold',
  '800': 'PlusJakartaSans_800ExtraBold',
};

/** Soft shadow that reads as elevation on light backgrounds and disappears in dark mode. */
export const elevation = (t: Theme, level: 1 | 2 | 3 = 1) => ({
  shadowColor: t.shadow,
  shadowOpacity: t.dark ? 0 : [0, 0.05, 0.09, 0.16][level],
  shadowRadius: [0, 8, 16, 24][level],
  shadowOffset: { width: 0, height: [0, 2, 6, 10][level] },
  elevation: t.dark ? 0 : [0, 1, 3, 8][level],
});

export function useTheme(): Theme {
  const pref = useUserStore((s) => s.themePref);
  const system = useColorScheme();
  const isDark = pref === 'system' ? system === 'dark' : pref === 'dark';
  return isDark ? dark : light;
}

/**
 * Swap `fontWeight` for the matching Plus Jakarta Sans family on every text style.
 * Plus Jakarta Sans has no Indian scripts, so for those languages we keep the system
 * font (which renders Devanagari, Tamil, Bengali… with proper weights) and leave
 * `fontWeight` as is.
 */
function withFonts<T extends Record<string, any>>(styles: T, latin: boolean): T {
  if (!latin) return styles;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(styles)) {
    if (v && typeof v === 'object' && (v.fontSize !== undefined || v.fontWeight !== undefined) && !v.fontFamily) {
      const { fontWeight, ...rest } = v;
      out[k] = { ...rest, fontFamily: FONT_FAMILY[String(fontWeight ?? '400')] ?? FONT_FAMILY['400'] };
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

/**
 * Define theme-aware styles once; each theme × script's StyleSheet is built a single
 * time and reused, so components never create style objects while rendering.
 */
type StyleMap = Parameters<typeof StyleSheet.create>[0];

export function makeStyles<const T extends StyleMap>(factory: (t: Theme) => T) {
  const cache = new Map<string, Readonly<T>>();
  return function useStyles(): Readonly<T> {
    const t = useTheme();
    const lang = useUserStore((st) => st.language);
    const latin = LATIN_LANGS.has(lang);
    const key = `${t.dark ? 'd' : 'l'}${latin ? 'L' : 'S'}`;
    let s = cache.get(key);
    if (!s) {
      s = StyleSheet.create(withFonts(factory(t), latin));
      cache.set(key, s);
    }
    return s;
  };
}

const LATIN_LANGS = new Set<string>(['en']);
