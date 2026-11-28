import { Linking } from 'react-native';
import { STORES } from '../mockData';
import type { GroceryItem, StoreId } from '../types';

/**
 * None of these apps offer a public ordering API, so "placing" an order means
 * opening the exact product (live prices) or a search for it (estimates) in the
 * store's app. These are universal links: they open the installed app, or the
 * website if it isn't installed.
 */
const SEARCH: Record<StoreId, (q: string) => string> = {
  blinkit: (q) => `https://blinkit.com/s/?q=${encodeURIComponent(q)}`,
  zepto: (q) => `https://www.zeptonow.com/search?query=${encodeURIComponent(q)}`,
  swiggy: (q) => `https://www.swiggy.com/instamart/search?custom_back=true&query=${encodeURIComponent(q)}`,
  bigbasket: (q) => `https://www.bigbasket.com/ps/?q=${encodeURIComponent(q)}`,
};

export function storeUrl(storeId: StoreId, product: GroceryItem) {
  return product.stores[storeId]?.url || SEARCH[storeId](`${product.name} ${product.quantity}`);
}

export async function openInStore(storeId: StoreId, product: GroceryItem) {
  try {
    await Linking.openURL(storeUrl(storeId, product));
    return true;
  } catch {
    return false;
  }
}

export const storeName = (id: StoreId) => STORES[id].name;
