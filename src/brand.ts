import type { StoreId } from './types';

/** Monogram badges for each store (brand colours, not logos). */
export const STORE_BRAND: Record<StoreId, { mark: string; bg: string; fg: string }> = {
  blinkit: { mark: 'b', bg: '#F8CB46', fg: '#1B1B1B' },
  zepto: { mark: 'z', bg: '#5B1E8E', fg: '#FFFFFF' },
  swiggy: { mark: 'IM', bg: '#FC8019', fg: '#FFFFFF' },
  bigbasket: { mark: 'bb', bg: '#689F1F', fg: '#FFFFFF' },
};

export interface CategoryMeta {
  label: string;
  emoji: string;
  tint: string;     // light mode tile background
  tintDark: string; // dark mode tile background
}

export const CATEGORY_META: Record<string, CategoryMeta> = {
  All: { label: 'All', emoji: '🛒', tint: '#E6F4EC', tintDark: 'rgba(61,214,140,0.12)' },
  'Fruits & Vegetables': { label: 'Fruits & Veg', emoji: '🥦', tint: '#E8F5DC', tintDark: 'rgba(132,204,22,0.13)' },
  'Dairy & Bread': { label: 'Dairy', emoji: '🥛', tint: '#E4EFFB', tintDark: 'rgba(96,165,250,0.13)' },
  'Snacks & Munchies': { label: 'Snacks', emoji: '🍿', tint: '#FFF0DC', tintDark: 'rgba(251,146,60,0.13)' },
  'Staples & Dals': { label: 'Staples', emoji: '🌾', tint: '#F8EEDD', tintDark: 'rgba(234,179,8,0.12)' },
  Beverages: { label: 'Beverages', emoji: '🥤', tint: '#F1E7FA', tintDark: 'rgba(192,132,252,0.13)' },
};

export const categoryTint = (category: string, dark: boolean) => {
  const m = CATEGORY_META[category] ?? CATEGORY_META.All;
  return dark ? m.tintDark : m.tint;
};
