/**
 * Avatar builder model. Avatars are drawn on-device with DiceBear's "Avataaars"
 * style (artwork by Pablo Stanley, free for personal and commercial use), so only
 * the small config below is stored in the user's Supabase profile — never an image.
 */
import { createAvatar } from '@dicebear/core';
import * as avataaars from '@dicebear/avataaars';

export interface AvatarConfig {
  skin: string;
  hair: string;          // 'none' = bald
  hairColor: string;
  eyes: string;
  eyebrows: string;
  mouth: string;
  beard: string;         // 'none'
  glasses: string;       // 'none'
  clothing: string;
  clothesColor: string;
  background: string;
}

type Option = { value: string; label: string };
const o = (value: string, label: string): Option => ({ value, label });

/** Curated choices: realistic skin tones, friendly expressions only. */
export const AVATAR_OPTIONS = {
  skin: [o('ffdbb4', 'Light'), o('edb98a', 'Fair'), o('d08b5b', 'Medium'), o('ae5d29', 'Tan'), o('614335', 'Deep')],
  hair: [
    o('shortFlat', 'Short'), o('shortRound', 'Round'), o('shortWaved', 'Wavy'), o('shortCurly', 'Curly'), o('sides', 'Sides'),
    o('theCaesar', 'Caesar'), o('theCaesarAndSidePart', 'Side part'), o('shaggy', 'Shaggy'), o('shaggyMullet', 'Mullet'),
    o('dreads01', 'Dreads'), o('frizzle', 'Frizzle'), o('fro', 'Afro'), o('froBand', 'Afro band'),
    o('straight01', 'Long'), o('straight02', 'Long 2'), o('straightAndStrand', 'Strand'), o('longButNotTooLong', 'Medium'),
    o('bob', 'Bob'), o('bun', 'Bun'), o('curly', 'Long curly'), o('curvy', 'Curvy'), o('bigHair', 'Big hair'),
    o('miaWallace', 'Fringe'), o('frida', 'Braids'), o('shavedSides', 'Shaved sides'),
    o('hijab', 'Hijab'), o('turban', 'Turban'), o('hat', 'Hat'), o('winterHat1', 'Beanie'), o('none', 'Bald'),
  ],
  hairColor: [
    o('2c1b18', 'Black'), o('4a312c', 'Dark brown'), o('724133', 'Brown'), o('a55728', 'Auburn'),
    o('b58143', 'Light brown'), o('d6b370', 'Blonde'), o('c93305', 'Red'), o('e8e1e1', 'Grey'), o('f59797', 'Pink'),
  ],
  eyes: [o('default', 'Default'), o('happy', 'Happy'), o('wink', 'Wink'), o('squint', 'Squint'), o('side', 'Side'), o('surprised', 'Surprised'), o('hearts', 'Hearts'), o('closed', 'Closed')],
  eyebrows: [o('defaultNatural', 'Natural'), o('raisedExcitedNatural', 'Raised'), o('flatNatural', 'Flat'), o('upDownNatural', 'Curious'), o('unibrowNatural', 'Unibrow'), o('default', 'Bold')],
  mouth: [o('smile', 'Smile'), o('default', 'Calm'), o('twinkle', 'Twinkle'), o('tongue', 'Cheeky'), o('serious', 'Serious'), o('eating', 'Eating')],
  beard: [o('none', 'None'), o('beardLight', 'Stubble'), o('beardMedium', 'Beard'), o('beardMajestic', 'Full beard'), o('moustacheFancy', 'Moustache'), o('moustacheMagnum', 'Big moustache')],
  glasses: [o('none', 'None'), o('prescription01', 'Classic'), o('prescription02', 'Thin'), o('round', 'Round'), o('wayfarers', 'Wayfarers'), o('kurt', 'Retro'), o('sunglasses', 'Sunglasses')],
  clothing: [o('hoodie', 'Hoodie'), o('shirtCrewNeck', 'T-shirt'), o('shirtVNeck', 'V-neck'), o('shirtScoopNeck', 'Scoop'), o('collarAndSweater', 'Sweater'), o('blazerAndShirt', 'Blazer'), o('blazerAndSweater', 'Smart'), o('overall', 'Overalls'), o('graphicShirt', 'Graphic tee')],
  clothesColor: [o('262e33', 'Charcoal'), o('3c4f5c', 'Slate'), o('25557c', 'Navy'), o('5199e4', 'Blue'), o('65c9ff', 'Sky'), o('a7ffc4', 'Mint'), o('ffffb1', 'Lemon'), o('ffafb9', 'Rose'), o('ff5c5c', 'Red'), o('e6e6e6', 'Grey'), o('ffffff', 'White')],
  background: [o('c7f0d8', 'Mint'), o('b6e3f4', 'Sky'), o('d1d4f9', 'Lavender'), o('ffd5dc', 'Blush'), o('ffdfbf', 'Peach'), o('fff3c4', 'Butter'), o('e5e7eb', 'Cloud'), o('0b8a55', 'SmartCart')],
} satisfies Record<keyof AvatarConfig, Option[]>;

export type AvatarPart = keyof AvatarConfig;

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: 'edb98a', hair: 'shortFlat', hairColor: '2c1b18', eyes: 'happy', eyebrows: 'defaultNatural',
  mouth: 'smile', beard: 'none', glasses: 'none', clothing: 'hoodie', clothesColor: '25557c', background: 'c7f0d8',
};

/** Keep only known values (profile metadata is user-editable, so never trust it blindly). */
export function sanitizeAvatar(raw: unknown): AvatarConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const out = { ...DEFAULT_AVATAR };
  for (const key of Object.keys(DEFAULT_AVATAR) as AvatarPart[]) {
    const v = (raw as Record<string, unknown>)[key];
    if (typeof v === 'string' && AVATAR_OPTIONS[key].some((opt) => opt.value === v)) out[key] = v;
  }
  return out;
}

export function randomAvatar(): AvatarConfig {
  const pick = (k: AvatarPart) => AVATAR_OPTIONS[k][Math.floor(Math.random() * AVATAR_OPTIONS[k].length)].value;
  const cfg = Object.fromEntries((Object.keys(DEFAULT_AVATAR) as AvatarPart[]).map((k) => [k, pick(k)])) as unknown as AvatarConfig;
  // Keep randomness pleasant: beards and glasses only sometimes
  if (Math.random() < 0.6) cfg.beard = 'none';
  if (Math.random() < 0.6) cfg.glasses = 'none';
  return cfg;
}

const cache = new Map<string, string>();

/** SVG markup for a config (memoised; thumbnails re-render the same configs often). */
export function avatarSvg(cfg: AvatarConfig, opts: { background?: boolean } = {}): string {
  const withBg = opts.background !== false;
  const key = JSON.stringify(cfg) + withBg;
  const hit = cache.get(key);
  if (hit) return hit;
  const svg = createAvatar(avataaars, {
    seed: 'smartcart', // fixes the few details we don't expose (hat colour, shirt graphic)
    skinColor: [cfg.skin],
    top: cfg.hair === 'none' ? ['shortFlat'] : [cfg.hair as never],
    topProbability: cfg.hair === 'none' ? 0 : 100,
    hairColor: [cfg.hairColor],
    hatColor: [cfg.clothesColor],
    eyes: [cfg.eyes as never],
    eyebrows: [cfg.eyebrows as never],
    mouth: [cfg.mouth as never],
    facialHair: cfg.beard === 'none' ? ['beardLight'] : [cfg.beard as never],
    facialHairProbability: cfg.beard === 'none' ? 0 : 100,
    facialHairColor: [cfg.hairColor],
    accessories: cfg.glasses === 'none' ? ['round'] : [cfg.glasses as never],
    accessoriesProbability: cfg.glasses === 'none' ? 0 : 100,
    accessoriesColor: ['262e33'],
    clothing: [cfg.clothing as never],
    clothesColor: [cfg.clothesColor],
    clothingGraphic: ['pizza'],
    backgroundColor: withBg ? [cfg.background] : ['transparent'],
    backgroundType: ['solid'],
  }).toString();
  if (cache.size > 300) cache.clear();
  cache.set(key, svg);
  return svg;
}
