/**
 * api.ts — Typed API client for SmartCart
 *
 * All network calls to the local backend go through here.
 * Handles fetch, error normalisation, and response types.
 */

import { API_BASE_URL } from './config';
import { GroceryItem, StoreConfig } from './mockData';

// ─── Types ─────────────────────────────────────────────────────────────────

export interface PriceHistoryPoint {
  day: string;   // e.g. 'Mon'
  price: number;
}

export interface FlashDeal {
  productId: string;
  tag: string;
  discountPercent: number;
  accent: string;
}

export interface FlashDealsResponse {
  deals: FlashDeal[];
  expiresAt: number;       // unix ms
  secondsRemaining: number;
}

export interface ProductsResponse {
  products: GroceryItem[];
  fetchedAt: string;
}

// ─── Helpers ───────────────────────────────────────────────────────────────

const TIMEOUT_MS = 8000;

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// ─── API calls ─────────────────────────────────────────────────────────────

export async function fetchProducts(
  pincode: string,
  search: string = '',
  category: string = 'All'
): Promise<ProductsResponse> {
  const params = new URLSearchParams({ pincode, search, category });
  const res = await fetchWithTimeout(`${API_BASE_URL}/api/products?${params}`);
  if (!res.ok) throw new Error(`Server error: ${res.status}`);
  return res.json() as Promise<ProductsResponse>;
}

export async function fetchPriceHistory(
  productId: string,
  store: string,
  pincode: string
): Promise<PriceHistoryPoint[]> {
  const params = new URLSearchParams({ pincode, store });
  const res = await fetchWithTimeout(
    `${API_BASE_URL}/api/products/${productId}/history?${params}`
  );
  if (!res.ok) throw new Error(`Server error: ${res.status}`);
  const data = await res.json() as { history: PriceHistoryPoint[] };
  return data.history;
}

export async function fetchFlashDeals(): Promise<FlashDealsResponse> {
  const res = await fetchWithTimeout(`${API_BASE_URL}/api/flash-deals`);
  if (!res.ok) throw new Error(`Server error: ${res.status}`);
  return res.json() as Promise<FlashDealsResponse>;
}

export async function fetchStores(): Promise<Record<string, StoreConfig>> {
  const res = await fetchWithTimeout(`${API_BASE_URL}/api/stores`);
  if (!res.ok) throw new Error(`Server error: ${res.status}`);
  const data = await res.json() as { stores: Record<string, StoreConfig> };
  return data.stores;
}

export async function pingBackend(): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/health`);
    return res.ok;
  } catch {
    return false;
  }
}
