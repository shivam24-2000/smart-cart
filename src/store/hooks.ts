import { useEffect, useMemo } from 'react';
import * as Haptics from 'expo-haptics';
import { toast } from '../components/Toast';
import { tr } from '../i18n';
import { rupees } from '../lib/format';
import { bestStoreFor, CartEntry, compareCart } from '../lib/optimizer';
import { STORES } from '../mockData';
import { useCartStore } from './cart';
import { useCatalogStore } from './catalog';
import { useUi } from './ui';
import { useUserStore } from './user';

/** Cart lines joined with the latest prices. Items no longer in the catalog are skipped. */
export function useCartEntries(): CartEntry[] {
  const lines = useCartStore((s) => s.lines);
  const byId = useCatalogStore((s) => s.byId);
  return useMemo(
    () => Object.entries(lines).flatMap(([id, quantity]) => (byId[id] ? [{ product: byId[id], quantity }] : [])),
    [lines, byId]
  );
}

export function useCartComparison() {
  const entries = useCartEntries();
  return useMemo(() => ({ entries, ...compareCart(entries) }), [entries]);
}

/** The plan the user picked (falls back to the recommendation if it no longer applies). */
export function useChosenPlan() {
  const cmp = useCartComparison();
  const choice = useUi((s) => s.planChoice);
  const recommended = cmp.bestSplit ?? cmp.bestSingle;
  let plan = recommended;
  if (choice?.kind === 'split' && cmp.bestSplit) plan = cmp.bestSplit;
  if (choice?.kind === 'single') plan = cmp.singles.find((p) => p.singleStore === choice.storeId) ?? recommended;
  return { ...cmp, plan, recommended };
}

/** Fires a toast when a product drops to or below an active price alert. */
export function usePriceAlertWatcher() {
  const products = useCatalogStore((s) => s.products);
  useEffect(() => {
    const { alerts, markAlertsFired } = useUserStore.getState();
    const active = alerts.filter((a) => a.isActive);
    if (!active.length || !products.length) return;
    const fired: string[] = [];
    for (const a of active) {
      const p = products.find((x) => x.id === a.productId);
      if (!p) continue;
      const best = bestStoreFor(p);
      if (best.price <= a.targetPrice) {
        fired.push(a.productId);
        if (fired.length === 1) {
          toast(tr('Price drop: {item} is {price} on {store}', { item: p.name, price: rupees(best.price), store: STORES[best.storeId].name }));
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      }
    }
    if (fired.length) markAlertsFired(fired);
  }, [products]);
}
