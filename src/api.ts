/**
 * api.ts — typed client for the SmartCart backend.
 */
import { API_BASE_URL } from './config';
import type { GroceryItem } from './types';

export interface ProductsResponse {
  products: GroceryItem[];
  fetchedAt: string;
}

const TIMEOUT_MS = 6000;

async function getJson<T>(path: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`Server error: ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export function fetchProducts(pincode: string): Promise<ProductsResponse> {
  return getJson<ProductsResponse>(`/api/products?${new URLSearchParams({ pincode })}`);
}
