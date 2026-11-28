import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { fetchProducts } from '../api';
import { getGroceryItems, STORE_IDS } from '../mockData';
import type { GroceryItem } from '../types';
import { useUserStore } from './user';

interface CatalogState {
  products: GroceryItem[];
  byId: Record<string, GroceryItem>;
  status: 'loading' | 'ready';
  offline: boolean; // true when showing bundled estimates because the backend is unreachable
  lastUpdated: number | null;
  refreshing: boolean;
  load: (pincode: string, opts?: { refreshing?: boolean }) => Promise<void>;
}

const sameStores = (a: GroceryItem, b: GroceryItem) =>
  STORE_IDS.every((s) => {
    const x = a.stores[s];
    const y = b.stores[s];
    return x.price === y.price && x.originalPrice === y.originalPrice && x.inStock === y.inStock &&
      x.source === y.source && x.deliveryTime === y.deliveryTime && x.url === y.url;
  });

/**
 * Keep the previous object for every product whose prices did not change, so
 * memoised rows skip re-rendering when the 60 s poll returns the same data.
 */
function mergeProducts(prev: Record<string, GroceryItem>, next: GroceryItem[]) {
  let changed = Object.keys(prev).length !== next.length;
  const products = next.map((p) => {
    const old = prev[p.id];
    if (old && sameStores(old, p) && old.name === p.name && old.image === p.image) return old;
    changed = true;
    return p;
  });
  return { products, changed };
}

let inflight: { pincode: string; promise: Promise<void> } | null = null;
let latestPincode = '';

export const useCatalogStore = create<CatalogState>()((set, get) => ({
  products: [],
  byId: {},
  status: 'loading',
  offline: false,
  lastUpdated: null,
  refreshing: false,

  load: async (pincode, opts) => {
    latestPincode = pincode;
    if (inflight?.pincode === pincode) return inflight.promise; // never stack requests
    if (opts?.refreshing) set({ refreshing: true });
    const promise = (async () => {
      let fresh: GroceryItem[];
      let offline = false;
      try {
        const data = await fetchProducts(pincode);
        if (!Array.isArray(data.products) || data.products.length === 0) throw new Error('empty');
        fresh = data.products;
      } catch {
        fresh = getGroceryItems(pincode);
        offline = true;
      }
      if (pincode !== latestPincode) return; // user switched location meanwhile
      const { products, changed } = mergeProducts(get().byId, fresh);
      set({
        ...(changed ? { products, byId: Object.fromEntries(products.map((p) => [p.id, p])) } : null),
        status: 'ready',
        offline,
        refreshing: false,
        lastUpdated: Date.now(),
      });
    })().finally(() => {
      if (inflight?.promise === promise) inflight = null;
    });
    inflight = { pincode, promise };
    return promise;
  },
}));

const POLL_MS = 60_000;

/** Loads the catalog for the active pincode and refreshes it every minute while the app is open. */
export function useCatalogSync() {
  const pincode = useUserStore((s) => s.location.code);

  useEffect(() => {
    const load = () => useCatalogStore.getState().load(pincode);
    // Changing pincode: drop old prices so we never show another city's numbers
    useCatalogStore.setState({ status: 'loading', products: [], byId: {} });
    load();

    let timer: ReturnType<typeof setInterval> | null = setInterval(load, POLL_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        load();
        if (!timer) timer = setInterval(load, POLL_MS);
      } else if (timer) {
        clearInterval(timer);
        timer = null;
      }
    });
    return () => {
      if (timer) clearInterval(timer);
      sub.remove();
    };
  }, [pincode]);
}
