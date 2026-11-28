export type StoreId = 'swiggy' | 'blinkit' | 'zepto' | 'bigbasket';

export interface StorePrice {
  price: number;
  originalPrice: number;
  inStock: boolean;
  deliveryTime: string; // e.g. "12 mins"
  /** 'live' = scraped from the store; 'estimate' = modelled, not a real quote. */
  source?: 'live' | 'estimate';
  updatedAt?: string;
  /** Product page (live) or search page (estimate) in the store's app/site. */
  url?: string;
}

export interface GroceryItem {
  id: string;
  name: string;
  brand: string;
  category: string;
  quantity: string;
  image: string;
  stores: Record<StoreId, StorePrice>;
}

export interface StoreConfig {
  id: StoreId;
  name: string;
  fullName: string;
  color: string;
  baseDeliveryFee: number;
  platformFee: number;
  freeDeliveryThreshold: number;
}

export interface Location {
  code: string; // pincode
  city: string;
}

export interface SavedAddress {
  id: string;
  label: 'Home' | 'Work' | 'Other';
  addressLine: string;
  pincode: string;
  city: string;
}

export interface OrderLine {
  productId: string;
  name: string;
  quantity: number;
  price: number; // line total
}

export interface Order {
  id: string;
  createdAt: string; // ISO
  storeId: StoreId;
  total: number;
  saved: number;
  items: OrderLine[];
}

export interface PriceAlert {
  id: string;
  productId: string;
  productName: string;
  targetPrice: number;
  createdAt: string;
  isActive: boolean;
}
