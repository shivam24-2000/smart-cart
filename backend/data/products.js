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
    image: 'https://images.openfoodfacts.org/images/products/890/126/201/0016/front_en.53.400.jpg',
  },
  {
    id: '7',
    name: 'Nandini GoodLife Toned Milk',
    brand: 'Nandini',
    category: 'Dairy & Bread',
    quantity: '1 L',
    image: 'https://images.openfoodfacts.org/images/products/890/603/667/0212/front_en.3.400.jpg',
  },
  {
    id: '8',
    name: 'Fresh Paneer (Cottage Cheese)',
    brand: 'Mother Dairy',
    category: 'Dairy & Bread',
    quantity: '200 g',
    image: 'https://images.openfoodfacts.org/images/products/890/164/800/0716/front_en.3.400.jpg',
  },
  {
    id: '9',
    name: 'Harvest Gold White Bread',
    brand: 'Harvest Gold',
    category: 'Dairy & Bread',
    quantity: '400 g',
    image: 'https://images.openfoodfacts.org/images/products/890/602/046/0027/front_en.3.400.jpg',
  },
  {
    id: '10',
    name: 'Epigamia Greek Yogurt (Blueberry)',
    brand: 'Epigamia',
    category: 'Dairy & Bread',
    quantity: '90 g',
    image: 'https://images.openfoodfacts.org/images/products/890/605/963/5007/front_en.7.400.jpg',
  },
  {
    id: '11',
    name: "Lay's Potato Chips (Classic Salted)",
    brand: 'Lays',
    category: 'Snacks & Munchies',
    quantity: '50 g',
    image: 'https://images.openfoodfacts.org/images/products/890/149/110/1837/front_en.26.400.jpg',
  },
  {
    id: '12',
    name: 'Kurkure Masala Munch',
    brand: 'Kurkure',
    category: 'Snacks & Munchies',
    quantity: '82 g',
    image: 'https://images.openfoodfacts.org/images/products/890/149/136/1026/front_en.51.400.jpg',
  },
  {
    id: '13',
    name: 'Oreo Sandwich Cookies (Chocolate)',
    brand: 'Cadbury',
    category: 'Snacks & Munchies',
    quantity: '120 g',
    image: 'https://images.openfoodfacts.org/images/products/841/000/081/0004/front_da.163.400.jpg',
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
    image: 'https://images.openfoodfacts.org/images/products/762/220/227/1861/front_en.9.400.jpg',
  },
  {
    id: '16',
    name: 'Aashirvaad Shudh Chakki Atta',
    brand: 'Aashirvaad',
    category: 'Staples & Dals',
    quantity: '5 kg',
    image: 'https://images.openfoodfacts.org/images/products/890/172/501/6838/front_en.7.400.jpg',
  },
  {
    id: '17',
    name: 'Tata Salt (Iodized)',
    brand: 'Tata',
    category: 'Staples & Dals',
    quantity: '1 kg',
    image: 'https://images.openfoodfacts.org/images/products/890/404/390/1015/front_en.34.400.jpg',
  },
  {
    id: '18',
    name: 'Fortune Soya Health Oil',
    brand: 'Fortune',
    category: 'Staples & Dals',
    quantity: '1 L',
    image: 'https://images.openfoodfacts.org/images/products/890/600/728/0037/front_en.3.400.jpg',
  },
  {
    id: '19',
    name: 'Tata Sampann Toor Dal',
    brand: 'Tata Sampann',
    category: 'Staples & Dals',
    quantity: '1 kg',
    image: 'https://images.openfoodfacts.org/images/products/890/404/392/6216/front_en.5.400.jpg',
  },
  {
    id: '20',
    name: 'Coca-Cola Soft Drink',
    brand: 'Coca Cola',
    category: 'Beverages',
    quantity: '750 ml',
    image: 'https://images.openfoodfacts.org/images/products/000/004/210/5220/front_en.90.400.jpg',
  },
  {
    id: '21',
    name: 'Nescafe Classic Instant Coffee',
    brand: 'Nescafe',
    category: 'Beverages',
    quantity: '50 g',
    image: 'https://images.openfoodfacts.org/images/products/611/101/890/3185/front_ar.19.400.jpg',
  },
  {
    id: '22',
    name: 'Bisleri Packed Mineral Water',
    brand: 'Bisleri',
    category: 'Beverages',
    quantity: '1 L',
    image: 'https://images.openfoodfacts.org/images/products/890/601/729/0033/front_en.34.400.jpg',
  },
  {
    id: '23',
    name: 'Red Bull Energy Drink',
    brand: 'Red Bull',
    category: 'Beverages',
    quantity: '250 ml',
    image: 'https://images.openfoodfacts.org/images/products/000/009/016/2602/front_en.134.400.jpg',
  },
];

module.exports = { PRODUCTS, STORES, STORE_IDS, BASE_PRICES };
