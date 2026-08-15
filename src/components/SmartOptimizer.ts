import { GroceryItem, STORES, StoreConfig } from '../mockData';

export interface CartItem {
  product: GroceryItem;
  quantity: number;
}

export interface StoreAllocation {
  storeId: string;
  items: {
    product: GroceryItem;
    quantity: number;
    pricePerUnit: number;
    totalItemPrice: number;
  }[];
  itemsSubtotal: number;
  deliveryFee: number;
  platformFee: number;
  totalFee: number; // delivery + platform
  grandTotal: number;
}

export interface SplitCartResult {
  allocations: Record<string, StoreAllocation>;
  itemsSubtotal: number;
  totalFees: number;
  grandTotal: number;
}

export interface SingleStoreResult {
  storeId: string;
  storeName: string;
  color: string;
  itemsSubtotal: number;
  deliveryFee: number;
  platformFee: number;
  grandTotal: number;
  inStockCount: number; // how many of the cart items are in stock
  totalItemsCount: number;
  deliveryTime: string;
}

export function optimizeSplitCart(cart: CartItem[], preferredStoreMap: Record<string, string> = {}): SplitCartResult {
  const allocations: Record<string, StoreAllocation> = {};

  // Initialize allocations for each active store
  Object.keys(STORES).forEach((storeKey) => {
    allocations[storeKey] = {
      storeId: storeKey,
      items: [],
      itemsSubtotal: 0,
      deliveryFee: 0,
      platformFee: 0,
      totalFee: 0,
      grandTotal: 0,
    };
  });

  // Allocate each item to the cheapest in-stock store (or preferred store if manually selected)
  cart.forEach(({ product, quantity }) => {
    let bestStoreId: 'swiggy' | 'blinkit' | 'zepto' | 'bigbasket' | null = null;
    const preferredId = preferredStoreMap[product.id];

    if (preferredId && product.stores[preferredId as keyof typeof product.stores]) {
      bestStoreId = preferredId as any;
    } else {
      let lowestPrice = Infinity;

      // Check all stores
      for (const storeKey of Object.keys(product.stores) as Array<keyof typeof product.stores>) {
        const storeDetails = product.stores[storeKey];
        if (storeDetails.inStock && storeDetails.price < lowestPrice) {
          lowestPrice = storeDetails.price;
          bestStoreId = storeKey;
        }
      }

      // Fallback: if out of stock everywhere, pick the absolute cheapest anyway
      if (!bestStoreId) {
        for (const storeKey of Object.keys(product.stores) as Array<keyof typeof product.stores>) {
          const storeDetails = product.stores[storeKey];
          if (storeDetails.price < lowestPrice) {
            lowestPrice = storeDetails.price;
            bestStoreId = storeKey;
          }
        }
      }
    }

    if (bestStoreId) {
      const pricePerUnit = product.stores[bestStoreId].price;
      const totalItemPrice = pricePerUnit * quantity;

      allocations[bestStoreId].items.push({
        product,
        quantity,
        pricePerUnit,
        totalItemPrice,
      });
      allocations[bestStoreId].itemsSubtotal += totalItemPrice;
    }
  });

  // Calculate fees and grand totals for each store allocation
  let itemsSubtotal = 0;
  let totalFees = 0;
  let grandTotal = 0;

  const activeAllocations: Record<string, StoreAllocation> = {};

  Object.entries(allocations).forEach(([storeId, allocation]) => {
    // Only include stores that have items allocated
    if (allocation.items.length > 0) {
      const config = STORES[storeId];

      // Calculate delivery fee based on threshold
      const deliveryFee = allocation.itemsSubtotal >= config.freeDeliveryThreshold ? 0 : config.baseDeliveryFee;
      const platformFee = config.platformFee;

      allocation.deliveryFee = deliveryFee;
      allocation.platformFee = platformFee;
      allocation.totalFee = deliveryFee + platformFee;
      allocation.grandTotal = allocation.itemsSubtotal + allocation.totalFee;

      itemsSubtotal += allocation.itemsSubtotal;
      totalFees += allocation.totalFee;
      grandTotal += allocation.grandTotal;

      activeAllocations[storeId] = allocation;
    }
  });

  return {
    allocations: activeAllocations,
    itemsSubtotal,
    totalFees,
    grandTotal,
  };
}

export function optimizeSingleStores(cart: CartItem[], preferredStoreMap: Record<string, string> = {}): SingleStoreResult[] {
  return Object.entries(STORES).map(([storeId, config]) => {
    let itemsSubtotal = 0;
    let inStockCount = 0;
    let maxDeliveryTimeMinutes = 0;

    cart.forEach(({ product, quantity }) => {
      // If there is a manual preferred store override, use that store's details
      const preferredId = preferredStoreMap[product.id];
      const targetStoreId = (preferredId && product.stores[preferredId as keyof typeof product.stores]) ? preferredId : storeId;
      
      const storeDetails = product.stores[targetStoreId as keyof typeof product.stores];
      if (storeDetails.inStock) {
        inStockCount++;
        itemsSubtotal += storeDetails.price * quantity;
      } else {
        // Still add price for out-of-stock items as comparison, or use fallback
        itemsSubtotal += storeDetails.price * quantity;
      }

      // Parse delivery time to find maximum in this store (e.g. "12 mins")
      const timeNum = parseInt(storeDetails.deliveryTime, 10) || 15;
      if (timeNum > maxDeliveryTimeMinutes) {
        maxDeliveryTimeMinutes = timeNum;
      }
    });

    const deliveryFee = itemsSubtotal >= config.freeDeliveryThreshold ? 0 : config.baseDeliveryFee;
    const platformFee = config.platformFee;
    const grandTotal = itemsSubtotal + deliveryFee + platformFee;

    // Format delivery time label
    let deliveryTimeLabel = `${maxDeliveryTimeMinutes} mins`;
    if (storeId === 'bigbasket' && maxDeliveryTimeMinutes > 20) {
      deliveryTimeLabel = '2-3 hours (BB Express)';
    }

    return {
      storeId,
      storeName: config.name,
      color: config.color,
      itemsSubtotal,
      deliveryFee,
      platformFee,
      grandTotal,
      inStockCount,
      totalItemsCount: cart.length,
      deliveryTime: deliveryTimeLabel,
    };
  });
}
