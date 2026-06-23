/**
 * Base product catalogue — no prices here.
 * Prices are computed dynamically by priceEngine.js
 */

const STORE_IDS = ['swiggy', 'blinkit', 'zepto', 'bigbasket'];

const STORES = {
  swiggy: {
    id: 'swiggy',
    name: 'Instamart',
    fullName: 'Swiggy Instamart',
    color: '#FF4500',
    baseDeliveryFee: 35,
    platformFee: 5,
    freeDeliveryThreshold: 199,
  },
  blinkit: {
    id: 'blinkit',
    name: 'Blinkit',
    fullName: 'Blinkit (Zomato)',
    color: '#F4C430',
    baseDeliveryFee: 29,
    platformFee: 6,
    freeDeliveryThreshold: 249,
  },
  zepto: {
    id: 'zepto',
    name: 'Zepto',
    fullName: 'Zepto',
    color: '#7F00FF',
    baseDeliveryFee: 25,
    platformFee: 4,
    freeDeliveryThreshold: 149,
  },
  bigbasket: {
    id: 'bigbasket',
    name: 'BigBasket',
    fullName: 'BigBasket (Now)',
    color: '#84C225',
    baseDeliveryFee: 15,
    platformFee: 2,
    freeDeliveryThreshold: 299,
  },
};

// Base prices indexed by numeric product ID (position 0 unused)
const BASE_PRICES = [
  0,   // [0] unused
  25,  // [1]  Fresh Banana
  140, // [2]  Shimla Apple
  35,  // [3]  Fresh Potato
  45,  // [4]  Organic Tomato
  60,  // [5]  Fresh Onion
  56,  // [6]  Amul Butter
  92,  // [7]  Nandini Milk
  98,  // [8]  Fresh Paneer
  48,  // [9]  Harvest Gold Bread
  85,  // [10] Epigamia Yogurt
  20,  // [11] Lay's Chips
  20,  // [12] Kurkure
  40,  // [13] Oreo
  55,  // [14] Haldiram's Bhujia
  95,  // [15] Cadbury Silk
  395, // [16] Aashirvaad Atta
  20,  // [17] Tata Salt
  185, // [18] Fortune Oil
  149, // [19] Toor Dal
  45,  // [20] Coca-Cola
  175, // [21] Nescafe Coffee
  20,  // [22] Bisleri Water
  125, // [23] Red Bull
];

const PRODUCTS = [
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
    name: "Lay's Potato Chips (Classic Salted)",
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
    name: "Haldiram's Bhujia Sev",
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
  },
];

module.exports = { PRODUCTS, STORES, STORE_IDS, BASE_PRICES };
