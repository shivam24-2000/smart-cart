import { create } from 'zustand';
import type { StoreId } from '../types';

export type Tab = 'shop' | 'cart' | 'account';
/** Which way of buying the cart the user picked; null = our recommendation. */
export type PlanChoice = { kind: 'split' } | { kind: 'single'; storeId: StoreId } | null;

interface UiState {
  tab: Tab;
  productId: string | null; // product sheet
  locationOpen: boolean;
  checkoutOpen: boolean;
  planChoice: PlanChoice;
  /** Incremented when the active tab is tapped again, so the screen scrolls to top. */
  scrollTopTick: number;
  setTab: (t: Tab) => void;
  tapTab: (t: Tab) => void;
  openProduct: (id: string | null) => void;
  setLocationOpen: (v: boolean) => void;
  setCheckoutOpen: (v: boolean) => void;
  setPlanChoice: (c: PlanChoice) => void;
}

export const useUi = create<UiState>()((set) => ({
  tab: 'shop',
  productId: null,
  locationOpen: false,
  checkoutOpen: false,
  planChoice: null,
  scrollTopTick: 0,
  setTab: (tab) => set({ tab }),
  tapTab: (tab) => set((s) => (s.tab === tab ? { scrollTopTick: s.scrollTopTick + 1 } : { tab })),
  openProduct: (productId) => set({ productId }),
  setLocationOpen: (locationOpen) => set({ locationOpen }),
  setCheckoutOpen: (checkoutOpen) => set({ checkoutOpen }),
  setPlanChoice: (planChoice) => set({ planChoice }),
}));
