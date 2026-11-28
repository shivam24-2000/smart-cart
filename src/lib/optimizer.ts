import { STORE_IDS, STORES } from '../mockData';
import type { GroceryItem, StoreId } from '../types';

export interface CartEntry {
  product: GroceryItem;
  quantity: number;
}

export interface PlanLine {
  product: GroceryItem;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface StorePlan {
  storeId: StoreId;
  lines: PlanLine[];
  subtotal: number;
  deliveryFee: number;
  platformFee: number;
  total: number;
  /** ₹ still needed to unlock free delivery (0 when already free). */
  toFreeDelivery: number;
  deliveryTime: string;
}

export interface CartPlan {
  stores: StorePlan[];
  subtotal: number;
  fees: number;
  total: number;
  /** Items no store in this plan has in stock (excluded from totals). */
  unavailable: GroceryItem[];
  hasEstimates: boolean;
  /** Set for "everything from one app" plans. */
  singleStore?: StoreId;
}

export interface CartComparison {
  singles: CartPlan[]; // one plan per store, best first
  bestSingle: CartPlan | null;
  /** Cheapest multi-store plan, only if it beats the best single store. */
  bestSplit: CartPlan | null;
  /** Total at the most expensive store that has everything — the "savings" baseline. */
  worstSingleTotal: number;
}

function buildStorePlan(storeId: StoreId, lines: PlanLine[]): StorePlan {
  const cfg = STORES[storeId];
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const deliveryFee = subtotal >= cfg.freeDeliveryThreshold ? 0 : cfg.baseDeliveryFee;
  const mins = Math.max(...lines.map((l) => parseInt(l.product.stores[storeId].deliveryTime, 10) || 15));
  return {
    storeId,
    lines,
    subtotal,
    deliveryFee,
    platformFee: cfg.platformFee,
    total: subtotal + deliveryFee + cfg.platformFee,
    toFreeDelivery: Math.max(cfg.freeDeliveryThreshold - subtotal, 0),
    deliveryTime: `${mins} mins`,
  };
}

/** Assign every item to the cheapest in-stock store within `storeSet`. */
function planFor(cart: CartEntry[], storeSet: StoreId[]): CartPlan {
  const byStore = new Map<StoreId, PlanLine[]>();
  const unavailable: GroceryItem[] = [];
  let hasEstimates = false;

  for (const { product, quantity } of cart) {
    let best: StoreId | null = null;
    for (const s of storeSet) {
      const p = product.stores[s];
      if (p.inStock && (best === null || p.price < product.stores[best].price)) best = s;
    }
    if (!best) {
      unavailable.push(product);
      continue;
    }
    const sp = product.stores[best];
    if (sp.source !== 'live') hasEstimates = true;
    const list = byStore.get(best) ?? [];
    list.push({ product, quantity, unitPrice: sp.price, total: sp.price * quantity });
    byStore.set(best, list);
  }

  const stores = [...byStore.entries()].map(([id, lines]) => buildStorePlan(id, lines));
  const subtotal = stores.reduce((s, p) => s + p.subtotal, 0);
  const total = stores.reduce((s, p) => s + p.total, 0);
  return { stores, subtotal, fees: total - subtotal, total, unavailable, hasEstimates };
}

const better = (a: CartPlan, b: CartPlan) =>
  a.unavailable.length - b.unavailable.length || a.total - b.total;

/**
 * Compare buying everything from one app against splitting across apps.
 * With 4 stores there are only 15 store combinations, so we try them all —
 * this accounts for delivery fees and free-delivery thresholds, which a simple
 * "cheapest store per item" split ignores.
 */
export function compareCart(cart: CartEntry[]): CartComparison {
  if (cart.length === 0) return { singles: [], bestSingle: null, bestSplit: null, worstSingleTotal: 0 };

  const singles = STORE_IDS.map((s) => ({ ...planFor(cart, [s]), singleStore: s })).sort(better);
  const bestSingle = singles[0];

  let bestSplit: CartPlan | null = null;
  for (let mask = 1; mask < 1 << STORE_IDS.length; mask++) {
    const set = STORE_IDS.filter((_, i) => mask & (1 << i));
    if (set.length < 2) continue;
    const plan = planFor(cart, set);
    if (plan.stores.length < 2) continue; // collapsed to a single store
    if (!bestSplit || better(plan, bestSplit) < 0) bestSplit = plan;
  }
  if (bestSplit && better(bestSplit, bestSingle) >= 0) bestSplit = null;

  const complete = singles.filter((p) => p.unavailable.length === 0);
  const worstSingleTotal = complete.length ? Math.max(...complete.map((p) => p.total)) : bestSingle.total;

  return { singles, bestSingle, bestSplit, worstSingleTotal };
}

/** Cheapest in-stock store for a single product. */
export function bestStoreFor(product: GroceryItem): { storeId: StoreId; price: number } {
  let best: StoreId = STORE_IDS[0];
  let found = false;
  for (const s of STORE_IDS) {
    const p = product.stores[s];
    if (!p.inStock) continue;
    if (!found || p.price < product.stores[best].price) { best = s; found = true; }
  }
  return { storeId: best, price: product.stores[best].price };
}

export function priceSpread(product: GroceryItem) {
  const prices = STORE_IDS.map((s) => product.stores[s].price);
  const max = Math.max(...prices);
  const min = bestStoreFor(product).price;
  return { min, max, saving: Math.max(max - min, 0) };
}
