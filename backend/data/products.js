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
    image: 'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '2',
    name: 'Shimla Apple (Red)',
    brand: 'Fresho',
    category: 'Fruits & Vegetables',
    quantity: '1 kg',
    image: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '3',
    name: 'Fresh Potato (Aloo)',
    brand: 'Local Organic',
    category: 'Fruits & Vegetables',
    quantity: '1 kg',
    image: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '4',
    name: 'Organic Tomato (Tamatar)',
    brand: 'Fresho Organic',
    category: 'Fruits & Vegetables',
    quantity: '500 g',
    image: 'https://images.unsplash.com/photo-1595855759920-86582396756a?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '5',
    name: 'Fresh Onion (Pyaz)',
    brand: 'Local',
    category: 'Fruits & Vegetables',
    quantity: '1 kg',
    image: 'https://images.unsplash.com/photo-1508747703725-719777637510?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '6',
    name: 'Amul Butter (Salted)',
    brand: 'Amul',
    category: 'Dairy & Bread',
    quantity: '100 g',
    image: 'https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '7',
    name: 'Nandini GoodLife Toned Milk',
    brand: 'Nandini',
    category: 'Dairy & Bread',
    quantity: '1 L',
    image: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '8',
    name: 'Fresh Paneer (Cottage Cheese)',
    brand: 'Mother Dairy',
    category: 'Dairy & Bread',
    quantity: '200 g',
    image: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '9',
    name: 'Harvest Gold White Bread',
    brand: 'Harvest Gold',
    category: 'Dairy & Bread',
    quantity: '400 g',
    image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '10',
    name: 'Epigamia Greek Yogurt (Blueberry)',
    brand: 'Epigamia',
    category: 'Dairy & Bread',
    quantity: '90 g',
    image: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '11',
    name: "Lay's Potato Chips (Classic Salted)",
    brand: 'Lays',
    category: 'Snacks & Munchies',
    quantity: '50 g',
    image: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '12',
    name: 'Kurkure Masala Munch',
    brand: 'Kurkure',
    category: 'Snacks & Munchies',
    quantity: '82 g',
    image: 'https://images.unsplash.com/photo-1600952841320-db92ec4047ca?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '13',
    name: 'Oreo Sandwich Cookies (Chocolate)',
    brand: 'Cadbury',
    category: 'Snacks & Munchies',
    quantity: '120 g',
    image: 'https://images.unsplash.com/photo-1558961309-dbdf71799f1a?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '14',
    name: "Haldiram's Bhujia Sev",
    brand: 'Haldirams',
    category: 'Snacks & Munchies',
    quantity: '150 g',
    image: 'https://images.unsplash.com/photo-1601050690597-df056fb4ce78?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '15',
    name: 'Cadbury Dairy Milk Silk',
    brand: 'Cadbury',
    category: 'Snacks & Munchies',
    quantity: '60 g',
    image: 'https://images.unsplash.com/photo-1548907040-4d42b52115ca?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '16',
    name: 'Aashirvaad Shudh Chakki Atta',
    brand: 'Aashirvaad',
    category: 'Staples & Dals',
    quantity: '5 kg',
    image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '17',
    name: 'Tata Salt (Iodized)',
    brand: 'Tata',
    category: 'Staples & Dals',
    quantity: '1 kg',
    image: 'https://images.unsplash.com/photo-1604882737321-e6937fd6f519?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '18',
    name: 'Fortune Soya Health Oil',
    brand: 'Fortune',
    category: 'Staples & Dals',
    quantity: '1 L',
    image: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '19',
    name: 'Tata Sampann Toor Dal',
    brand: 'Tata Sampann',
    category: 'Staples & Dals',
    quantity: '1 kg',
    image: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '20',
    name: 'Coca-Cola Soft Drink',
    brand: 'Coca Cola',
    category: 'Beverages',
    quantity: '750 ml',
    image: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '21',
    name: 'Nescafe Classic Instant Coffee',
    brand: 'Nescafe',
    category: 'Beverages',
    quantity: '50 g',
    image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '22',
    name: 'Bisleri Packed Mineral Water',
    brand: 'Bisleri',
    category: 'Beverages',
    quantity: '1 L',
    image: 'https://images.unsplash.com/photo-1608885898957-a599fb15d486?w=500&auto=format&fit=crop&q=60',
  },
  {
    id: '23',
    name: 'Red Bull Energy Drink',
    brand: 'Red Bull',
    category: 'Beverages',
    quantity: '250 ml',
    image: 'https://images.unsplash.com/photo-1622543956221-1774223af53e?w=500&auto=format&fit=crop&q=60',
  },
];

module.exports = { PRODUCTS, STORES, STORE_IDS, BASE_PRICES };
