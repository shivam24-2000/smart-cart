/**
 * Cart actions with user feedback (toasts, undo). UI code calls these instead of
 * mutating the cart store directly, so feedback is consistent everywhere.
 */
import { toast } from '../components/Toast';
import { useCartStore } from './cart';
import { useCatalogStore } from './catalog';
import { useUi } from './ui';

const nameOf = (id: string) => useCatalogStore.getState().byId[id]?.name ?? 'Item';
const short = (s: string) => (s.length > 28 ? `${s.slice(0, 26)}…` : s);

export function addToCart(id: string, opts: { quiet?: boolean } = {}) {
  const before = useCartStore.getState().lines[id] ?? 0;
  useCartStore.getState().add(id);
  // Only announce the first unit; repeated taps on + shouldn't spam toasts.
  if (before === 0 && !opts.quiet && useUi.getState().tab !== 'cart') {
    toast(`Added ${short(nameOf(id))}`, {
      action: { label: 'View cart', onPress: () => { useUi.getState().openProduct(null); useUi.getState().setTab('cart'); } },
      duration: 2600,
    });
  }
}

export function removeFromCart(id: string) {
  const before = useCartStore.getState().lines[id] ?? 0;
  useCartStore.getState().remove(id);
  if (before === 1) {
    toast(`Removed ${short(nameOf(id))}`, {
      action: { label: 'Undo', onPress: () => useCartStore.getState().add(id) },
    });
  }
}

export function clearCart() {
  const snapshot = { ...useCartStore.getState().lines };
  const count = Object.values(snapshot).reduce((a, b) => a + b, 0);
  if (!count) return;
  useCartStore.getState().clear();
  toast(`Cleared ${count} item${count > 1 ? 's' : ''}`, {
    action: { label: 'Undo', onPress: () => useCartStore.getState().restore(snapshot) },
  });
}

/** Put a past order's items back in the cart. Skips products no longer sold. */
export function reorder(items: { productId: string; quantity: number }[]) {
  const byId = useCatalogStore.getState().byId;
  const available = items.filter((i) => byId[i.productId]);
  if (!available.length) {
    toast('These items aren’t available at your current location');
    return;
  }
  useCartStore.getState().addMany(Object.fromEntries(available.map((i) => [i.productId, i.quantity])));
  const skipped = items.length - available.length;
  toast(`Added ${available.length} item${available.length > 1 ? 's' : ''} to cart${skipped ? ` (${skipped} unavailable)` : ''}`, {
    action: { label: 'View cart', onPress: () => useUi.getState().setTab('cart') },
  });
}
