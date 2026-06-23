export interface StorePrice {
  price: number;
  originalPrice: number; // for showing discount
  inStock: boolean;
  deliveryTime: string; // e.g. "10-15 mins"
}

export interface GroceryItem {
  id: string;
  name: string;
  brand: string;
  category: string;
  quantity: string; // e.g. "1 kg", "500 ml"
  image: string; // Unsplash image url
  stores: {
    swiggy: StorePrice;
    blinkit: StorePrice;
    zepto: StorePrice;
    bigbasket: StorePrice;
  };
}

export interface StoreConfig {
  id: 'swiggy' | 'blinkit' | 'zepto' | 'bigbasket';
  name: string;
  fullName: string;
  color: string; // hex color for UI branding
  baseDeliveryFee: number;
  platformFee: number;
  freeDeliveryThreshold: number;
}

export const STORES: Record<string, StoreConfig> = {
  swiggy: {
    id: 'swiggy',
    name: 'Instamart',
    fullName: 'Swiggy Instamart',
    color: '#FF4500', // orange-red
    baseDeliveryFee: 35,
    platformFee: 5,
    freeDeliveryThreshold: 199,
  },
  blinkit: {
    id: 'blinkit',
    name: 'Blinkit',
    fullName: 'Blinkit (Zomato)',
    color: '#F4C430', // yellow
    baseDeliveryFee: 29,
    platformFee: 6,
    freeDeliveryThreshold: 249,
  },
  zepto: {
    id: 'zepto',
    name: 'Zepto',
    fullName: 'Zepto',
    color: '#7F00FF', // purple
    baseDeliveryFee: 25,
    platformFee: 4,
    freeDeliveryThreshold: 149,
  },
  bigbasket: {
    id: 'bigbasket',
    name: 'BigBasket',
    fullName: 'BigBasket (Now)',
    color: '#84C225', // green
    baseDeliveryFee: 15,
    platformFee: 2,
    freeDeliveryThreshold: 299,
  },
};

export const CATEGORIES = [
  'All',
  'Fruits & Vegetables',
  'Dairy & Bread',
  'Snacks & Munchies',
  'Staples & Dals',
  'Beverages',
];

export const PINCODES = [
  { code: '560001', city: 'Bangalore (Central)' },
  { code: '110001', city: 'New Delhi (Connaught Place)' },
  { code: '400001', city: 'Mumbai (Fort)' },
  { code: '600001', city: 'Chennai (George Town)' },
];

const RAW_GROCERY_ITEMS: Omit<GroceryItem, 'stores'>[] = [
  {
    id: '1',
    name: 'Fresh Banana (Robusta)',
    brand: 'Fresho',
    category: 'Fruits & Vegetables',
    quantity: '500 g',
    image: 'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '2',
    name: 'Shimla Apple (Red)',
    brand: 'Fresho',
    category: 'Fruits & Vegetables',
    quantity: '1 kg',
    image: 'https://images.unsplash.com/photo-1568702846914-96b305d2aaeb?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '3',
    name: 'Fresh Potato (Aloo)',
    brand: 'Local Organic',
    category: 'Fruits & Vegetables',
    quantity: '1 kg',
    image: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '4',
    name: 'Organic Tomato (Tamatar)',
    brand: 'Fresho Organic',
    category: 'Fruits & Vegetables',
    quantity: '500 g',
    image: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '5',
    name: 'Fresh Onion (Pyaz)',
    brand: 'Local',
    category: 'Fruits & Vegetables',
    quantity: '1 kg',
    image: 'https://images.unsplash.com/photo-1618519764620-7403abdbfee9?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '6',
    name: 'Amul Butter (Salted)',
    brand: 'Amul',
    category: 'Dairy & Bread',
    quantity: '100 g',
    image: 'https://images.unsplash.com/photo-1628294895521-5079a405527a?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '7',
    name: 'Nandini GoodLife Toned Milk',
    brand: 'Nandini',
    category: 'Dairy & Bread',
    quantity: '1 L',
    image: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '8',
    name: 'Fresh Paneer (Cottage Cheese)',
    brand: 'Mother Dairy',
    category: 'Dairy & Bread',
    quantity: '200 g',
    image: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '9',
    name: 'Harvest Gold White Bread',
    brand: 'Harvest Gold',
    category: 'Dairy & Bread',
    quantity: '400 g',
    image: 'https://images.unsplash.com/photo-1549931319-a545dcf3bc73?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '10',
    name: 'Epigamia Greek Yogurt (Blueberry)',
    brand: 'Epigamia',
    category: 'Dairy & Bread',
    quantity: '90 g',
    image: 'https://images.unsplash.com/photo-1571244856353-fb08709476ab?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '11',
    name: 'Lay\'s Potato Chips (Classic Salted)',
    brand: 'Lays',
    category: 'Snacks & Munchies',
    quantity: '50 g',
    image: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '12',
    name: 'Kurkure Masala Munch',
    brand: 'Kurkure',
    category: 'Snacks & Munchies',
    quantity: '82 g',
    image: 'https://images.unsplash.com/photo-1627308595229-7830a5c91f9f?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '13',
    name: 'Oreo Sandwich Cookies (Chocolate)',
    brand: 'Cadbury',
    category: 'Snacks & Munchies',
    quantity: '120 g',
    image: 'https://images.unsplash.com/photo-1558961309-dbdf71799f1a?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '14',
    name: 'Haldiram\'s Bhujia Sev',
    brand: 'Haldirams',
    category: 'Snacks & Munchies',
    quantity: '150 g',
    image: 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '15',
    name: 'Cadbury Dairy Milk Silk',
    brand: 'Cadbury',
    category: 'Snacks & Munchies',
    quantity: '60 g',
    image: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '16',
    name: 'Aashirvaad Shudh Chakki Atta',
    brand: 'Aashirvaad',
    category: 'Staples & Dals',
    quantity: '5 kg',
    image: 'https://images.unsplash.com/photo-1574316071802-0d684efa7bf5?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '17',
    name: 'Tata Salt (Iodized)',
    brand: 'Tata',
    category: 'Staples & Dals',
    quantity: '1 kg',
    image: 'https://images.unsplash.com/photo-1608797178974-15b35a61d121?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '18',
    name: 'Fortune Soya Health Oil',
    brand: 'Fortune',
    category: 'Staples & Dals',
    quantity: '1 L',
    image: 'https://images.unsplash.com/photo-1620706857370-e1b977f87baa?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '19',
    name: 'Tata Sampann Toor Dal',
    brand: 'Tata Sampann',
    category: 'Staples & Dals',
    quantity: '1 kg',
    image: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '20',
    name: 'Coca-Cola Soft Drink',
    brand: 'Coca Cola',
    category: 'Beverages',
    quantity: '750 ml',
    image: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '21',
    name: 'Nescafe Classic Instant Coffee',
    brand: 'Nescafe',
    category: 'Beverages',
    quantity: '50 g',
    image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '22',
    name: 'Bisleri Packed Mineral Water',
    brand: 'Bisleri',
    category: 'Beverages',
    quantity: '1 L',
    image: 'https://images.unsplash.com/photo-1560064838-89ab01d67a99?w=500&auto=format&fit=crop&q=80',
  },
  {
    id: '23',
    name: 'Red Bull Energy Drink',
    brand: 'Red Bull',
    category: 'Beverages',
    quantity: '250 ml',
    image: 'https://images.unsplash.com/photo-1622543956221-1774223af53e?w=500&auto=format&fit=crop&q=80',
  }
];

// Helper to seed prices deterministically based on product ID and pincode
function generateStorePrice(
  itemId: string,
  store: keyof typeof STORES,
  pincode: string
): StorePrice {
  // Use product id, store name hash, and pincode to create a pseudo-random seed
  const seedString = `${itemId}-${store}-${pincode}`;
  let hash = 0;
  for (let i = 0; i < seedString.length; i++) {
    hash = seedString.charCodeAt(i) + ((hash << 5) - hash);
  }
  
  // Dynamic factor based on pincode to vary prices by region
  const pincodeInt = parseInt(pincode, 10);
  const regionFactor = (pincodeInt % 10) * 0.02 - 0.05; // -5% to +5% region price shift

  // Base price calculation (arbitrary but consistent per item id)
  const idNum = parseInt(itemId, 10);
  const basePrices = [
    0, 25, 140, 35, 45, 60, 56, 92, 98, 48, 85, 20, 20, 40, 55, 95, 395, 20, 185, 149, 45, 175, 20, 125
  ];
  const basePrice = basePrices[idNum] || 50;

  // Store modifiers
  let storeMultiplier = 1.0;
  let deliveryTimeRange = '';
  let stockProbability = 0.95;

  switch (store) {
    case 'swiggy':
      storeMultiplier = 1.02; // Instamart is slightly premium
      deliveryTimeRange = `${10 + (Math.abs(hash) % 8)} mins`;
      stockProbability = 0.96;
      break;
    case 'blinkit':
      storeMultiplier = 1.01;
      deliveryTimeRange = `${8 + (Math.abs(hash) % 10)} mins`;
      stockProbability = 0.94;
      break;
    case 'zepto':
      storeMultiplier = 0.98; // Zepto is competitive
      deliveryTimeRange = `${7 + (Math.abs(hash) % 8)} mins`;
      stockProbability = 0.92;
      break;
    case 'bigbasket':
      storeMultiplier = 0.95; // BB is cheapest but slightly slower
      deliveryTimeRange = `${20 + (Math.abs(hash) % 25)} mins`;
      stockProbability = 0.98;
      break;
  }

  // Calculate final prices
  const modifier = 1 + ((hash % 10) * 0.01) + regionFactor; // -10% to +10% random flux
  const price = Math.round(basePrice * storeMultiplier * modifier);
  
  // Ensure the price is always at least 5 rupees and discounts are realistic
  const finalPrice = Math.max(price, 5);
  const discountMultiplier = 1.05 + ((Math.abs(hash) % 4) * 0.05); // 5% to 20% discount
  const originalPrice = Math.round(finalPrice * discountMultiplier);

  const inStock = (Math.abs(hash) % 100) < (stockProbability * 100);

  return {
    price: finalPrice,
    originalPrice,
    inStock,
    deliveryTime: deliveryTimeRange,
  };
}

export function getGroceryItems(pincode: string, search: string = '', category: string = 'All'): GroceryItem[] {
  const filtered = RAW_GROCERY_ITEMS.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(search.toLowerCase()) || 
                          item.brand.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = category === 'All' || item.category === category;
    return matchesSearch && matchesCategory;
  });

  return filtered.map((item) => ({
    ...item,
    stores: {
      swiggy: generateStorePrice(item.id, 'swiggy', pincode),
      blinkit: generateStorePrice(item.id, 'blinkit', pincode),
      zepto: generateStorePrice(item.id, 'zepto', pincode),
      bigbasket: generateStorePrice(item.id, 'bigbasket', pincode),
    },
  }));
}

// Generate price history for a given product over 7 days for charts
export function getPriceHistory(itemId: string, store: keyof typeof STORES, pincode: string) {
  const history = [];
  const today = new Date();
  
  for (let i = 6; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);
    
    // Seed using day offset
    const seedString = `${itemId}-${store}-${pincode}-day-${i}`;
    let hash = 0;
    for (let j = 0; j < seedString.length; j++) {
      hash = seedString.charCodeAt(j) + ((hash << 5) - hash);
    }
    
    const storePrice = generateStorePrice(itemId, store, pincode);
    const flux = 1 + ((hash % 8) * 0.02 - 0.08); // -8% to +6% daily change
    const price = Math.max(Math.round(storePrice.price * flux), 5);
    
    history.push({
      day: date.toLocaleDateString('en-IN', { weekday: 'short' }),
      price,
    });
  }
  
  return history;
}
