import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * The cart stores only product ids and quantities. Prices are always read from
 * the latest catalog, so the comparison never uses stale prices.
 */
interface CartState {
  lines: Record<string, number>; // productId → quantity
  add: (productId: string) => void;
  remove: (productId: string) => void;
  removeAll: (productIds: string[]) => void;
  /** Add quantities on top of what's already in the cart (re-order). */
  addMany: (lines: Record<string, number>) => void;
  /** Replace the whole cart (used by undo). */
  restore: (lines: Record<string, number>) => void;
  clear: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      lines: {},
      add: (id) => set({ lines: { ...get().lines, [id]: (get().lines[id] ?? 0) + 1 } }),
      remove: (id) => {
        const { [id]: qty = 0, ...rest } = get().lines;
        set({ lines: qty > 1 ? { ...rest, [id]: qty - 1 } : rest });
      },
      removeAll: (ids) => {
        const lines = { ...get().lines };
        for (const id of ids) delete lines[id];
        set({ lines });
      },
      addMany: (more) => {
        const lines = { ...get().lines };
        for (const [id, q] of Object.entries(more)) lines[id] = (lines[id] ?? 0) + q;
        set({ lines });
      },
      restore: (lines) => set({ lines }),
      clear: () => set({ lines: {} }),
    }),
    { name: 'smartcart-cart-v2', storage: createJSONStorage(() => AsyncStorage) }
  )
);

export const useCartQty = (productId: string) => useCartStore((s) => s.lines[productId] ?? 0);
export const useCartCount = () =>
  useCartStore((s) => Object.values(s.lines).reduce((a, b) => a + b, 0));
