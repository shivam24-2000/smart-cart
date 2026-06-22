import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  FlatList,
  Image,
  Modal,
  SafeAreaView,
  StatusBar,
  Dimensions,
  Platform,
  Animated,
  Pressable,
  Alert,
} from 'react-native';
import {
  Search,
  MapPin,
  ShoppingCart,
  ChevronDown,
  Plus,
  Minus,
  X,
  Zap,
  TrendingUp,
  AlertTriangle,
  Check,
  Sparkles,
  Info,
  Heart,
  Bell,
  Star,
  Award,
  Flame,
  Clock,
  Tag,
  ChevronRight,
  Leaf,
  User,
  ShieldCheck,
  Settings,
  LogOut,
  BarChart2,
  Package,
  Gift,
} from 'lucide-react-native';
import { GroceryItem, PINCODES, STORES } from './src/mockData';
import { CartItem, optimizeSplitCart, optimizeSingleStores } from './src/components/SmartOptimizer';
import {
  fetchProducts,
  fetchFlashDeals,
  fetchPriceHistory,
  FlashDeal,
  PriceHistoryPoint,
} from './src/api';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const CARD_WIDTH = (SCREEN_WIDTH - 48) / 2;

// ─── Flash deal timer (server-driven) ─────────────────────────────────
function useServerCountdown(expiresAt: number) {
  const [secs, setSecs] = useState(() => Math.max(0, Math.round((expiresAt - Date.now()) / 1000)));
  useEffect(() => {
    setSecs(Math.max(0, Math.round((expiresAt - Date.now()) / 1000)));
    const t = setInterval(() =>
      setSecs(Math.max(0, Math.round((expiresAt - Date.now()) / 1000))),
    1000);
    return () => clearInterval(t);
  }, [expiresAt]);
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

// ─── Animated pulse wrapper (for FAB) ─────────────────────────────────
function PulsingView({ children, style }: { children: React.ReactNode; style?: object }) {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.06, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    ).start();
  }, [pulse]);
  return (
    <Animated.View style={[style, { transform: [{ scale: pulse }] }]}>
      {children}
    </Animated.View>
  );
}

// ─── Fade-in card ─────────────────────────────────────────────────────
function FadeCard({ children, delay = 0, style }: { children: React.ReactNode; delay?: number; style?: object }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(16)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 350, delay, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 350, delay, useNativeDriver: true }),
    ]).start();
  }, [delay, opacity, translateY]);
  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

// ─── Inline Sparkline ─────────────────────────────────────────────────
function Sparkline({ data, color }: { data: number[]; color: string }) {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const H = 22;
  const W = 60;
  const step = W / (data.length - 1);

  return (
    <View style={{ width: W, height: H, justifyContent: 'flex-end' }}>
      {data.map((val, i) => {
        const h = Math.max(((val - min) / range) * H, 2);
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: i * step - 2,
              bottom: 0,
              width: 4,
              height: h,
              borderRadius: 2,
              backgroundColor: color,
              opacity: 0.7 + (i / data.length) * 0.3,
            }}
          />
        );
      })}
    </View>
  );
}

// ─── Splash Screen ─────────────────────────────────────────────────────
function SplashScreen({ onDone }: { onDone: () => void }) {
  const scale = useRef(new Animated.Value(0.4)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const tagOpacity = useRef(new Animated.Value(0)).current;
  const exitOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, friction: 5, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 400, useNativeDriver: true }),
      ]),
      Animated.timing(tagOpacity, { toValue: 1, duration: 400, delay: 200, useNativeDriver: true }),
      Animated.delay(800),
      Animated.timing(exitOpacity, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]).start(onDone);
  }, []);

  return (
    <Animated.View style={[styles.splash, { opacity: exitOpacity }]}>
      <Animated.View style={{ transform: [{ scale }], opacity, alignItems: 'center' }}>
        <View style={styles.splashIconRing}>
          <ShoppingCart size={52} color="#38BDF8" />
        </View>
        <Text style={styles.splashTitle}>SmartCart</Text>
      </Animated.View>
      <Animated.Text style={[styles.splashTagline, { opacity: tagOpacity }]}>
        Compare across Swiggy · Blinkit · Zepto · BigBasket{'\n'}and save every rupee 🛒
      </Animated.Text>
    </Animated.View>
  );
}

// ─── MAIN APP ────────────────────────────────────────────────────────────
export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [selectedPincode, setSelectedPincode] = useState(PINCODES[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<Set<string>>(new Set());
  const [selectedProduct, setSelectedProduct] = useState<GroceryItem | null>(null);
  const [isPincodeModalVisible, setIsPincodeModalVisible] = useState(false);
  const [isCartModalVisible, setIsCartModalVisible] = useState(false);
  const [isProfileVisible, setIsProfileVisible] = useState(false);
  const [optimizationStrategy, setOptimizationStrategy] = useState<'split' | 'single'>('single');
  const [totalSaved, setTotalSaved] = useState(0);
  const [notificationShown, setNotificationShown] = useState(false);

  // ─ Live data state ─────────────────────────────────────────────
  const [allProducts, setAllProducts] = useState<GroceryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [flashDeals, setFlashDeals] = useState<FlashDeal[]>([]);
  const [flashExpiresAt, setFlashExpiresAt] = useState<number>(Date.now() + 30 * 60 * 1000);
  const [productHistory, setProductHistory] = useState<PriceHistoryPoint[]>([]);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flashTimer = useServerCountdown(flashExpiresAt);

  // Load products from API
  const loadProducts = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setFetchError(null);
    try {
      const data = await fetchProducts(selectedPincode.code, '', 'All');
      setAllProducts(data.products);
      setLastUpdated(new Date());
    } catch (err: any) {
      setFetchError(err?.message ?? 'Could not reach backend. Is the server running?');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [selectedPincode.code]);

  // Load flash deals from API
  const loadFlashDeals = useCallback(async () => {
    try {
      const data = await fetchFlashDeals();
      setFlashDeals(data.deals);
      setFlashExpiresAt(data.expiresAt);
    } catch {
      // Flash deals are non-critical; fail silently
    }
  }, []);

  // Initial load + pincode change
  useEffect(() => {
    loadProducts();
    loadFlashDeals();
  }, [loadProducts, loadFlashDeals]);

  // 60-second auto-poll
  useEffect(() => {
    pollTimerRef.current = setInterval(() => {
      loadProducts(true);
      loadFlashDeals();
    }, 60 * 1000);
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [loadProducts, loadFlashDeals]);

  // Derived: filtered items (client-side filter on top of server data)
  const items = useMemo(() => {
    let filtered = allProducts;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (p) => p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q)
      );
    }
    if (selectedCategory !== 'All') {
      filtered = filtered.filter((p) => p.category === selectedCategory);
    }
    return filtered;
  }, [allProducts, searchQuery, selectedCategory]);

  // Derived: flash deal items enriched with product data
  const flashDealItems = useMemo(() =>
    flashDeals
      .map((fd) => ({ ...fd, product: allProducts.find((p) => p.id === fd.productId) }))
      .filter((fd) => fd.product),
  [flashDeals, allProducts]);

  // Pull-to-refresh
  const onRefresh = useCallback(() => {
    setIsRefreshing(true);
    loadProducts(false);
    loadFlashDeals();
  }, [loadProducts, loadFlashDeals]);

  // Load history when product detail opens
  useEffect(() => {
    if (!selectedProduct) { setProductHistory([]); return; }
    const bestStore = (() => {
      let best = '';
      let lo = Infinity;
      for (const [k, d] of Object.entries(selectedProduct.stores)) {
        if (d.inStock && d.price < lo) { lo = d.price; best = k; }
      }
      if (!best) {
        for (const [k, d] of Object.entries(selectedProduct.stores)) {
          if (d.price < lo) { lo = d.price; best = k; }
        }
      }
      return best;
    })();
    fetchPriceHistory(selectedProduct.id, bestStore, selectedPincode.code)
      .then(setProductHistory)
      .catch(() => setProductHistory([]));
  }, [selectedProduct, selectedPincode.code]);

  // Cart helpers
  const addToCart = useCallback((product: GroceryItem) => {
    setCart((prev) => {
      const ex = prev.find((i) => i.product.id === product.id);
      if (ex) return prev.map((i) => i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i);
      return [...prev, { product, quantity: 1 }];
    });
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => {
      const ex = prev.find((i) => i.product.id === productId);
      if (ex && ex.quantity > 1) return prev.map((i) => i.product.id === productId ? { ...i, quantity: i.quantity - 1 } : i);
      return prev.filter((i) => i.product.id !== productId);
    });
  }, []);

  const getCartCount = (productId: string) => cart.find((i) => i.product.id === productId)?.quantity ?? 0;

  const toggleWishlist = (productId: string) => {
    setWishlist((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  // Best deal helper
  const getBestDeal = (product: GroceryItem) => {
    let bestStore = '';
    let lowestPrice = Infinity;
    for (const [key, d] of Object.entries(product.stores)) {
      if (d.inStock && d.price < lowestPrice) { lowestPrice = d.price; bestStore = key; }
    }
    if (!bestStore) {
      for (const [key, d] of Object.entries(product.stores)) {
        if (d.price < lowestPrice) { lowestPrice = d.price; bestStore = key; }
      }
    }
    return { storeId: bestStore, storeName: STORES[bestStore]?.name || 'N/A', price: lowestPrice, color: STORES[bestStore]?.color || '#ffffff' };
  };

  // Optimizer
  const splitCartResults = useMemo(() => optimizeSplitCart(cart), [cart]);
  const singleStoreResults = useMemo(() => optimizeSingleStores(cart), [cart]);
  const cheapestSingleStore = useMemo(
    () => singleStoreResults.length ? [...singleStoreResults].sort((a, b) => a.grandTotal - b.grandTotal)[0] : null,
    [singleStoreResults]
  );
  const orderSavings = useMemo(() => {
    if (cart.length === 0) return 0;
    const avg = singleStoreResults.reduce((a, s) => a + s.grandTotal, 0) / singleStoreResults.length;
    const best = optimizationStrategy === 'split' ? splitCartResults.grandTotal : cheapestSingleStore?.grandTotal ?? 0;
    return Math.max(Math.round(avg - best), 0);
  }, [cart, optimizationStrategy, splitCartResults, singleStoreResults, cheapestSingleStore]);

  const handleCheckout = () => {
    setTotalSaved((prev) => prev + orderSavings);
    Alert.alert(
      '🎉 Order Placed!',
      `You saved ₹${orderSavings} on this order!\nLifetime savings: ₹${totalSaved + orderSavings}`,
      [{ text: 'Awesome!', onPress: () => { setCart([]); setIsCartModalVisible(false); } }]
    );
  };

  // Savings milestone notification
  useEffect(() => {
    if (totalSaved >= 100 && !notificationShown) {
      setNotificationShown(true);
      Alert.alert('🏆 Savings Milestone!', "You've saved over ₹100 using SmartCart! Keep comparing for more deals.");
    }
  }, [totalSaved]);

  if (showSplash) return <SplashScreen onDone={() => setShowSplash(false)} />;

  const cartTotal = optimizationStrategy === 'split' ? splitCartResults.grandTotal : cheapestSingleStore?.grandTotal ?? 0;
  const totalCartItems = cart.reduce((s, i) => s + i.quantity, 0);

  // ─ Loading skeleton ────────────────────────────────────────────
  if (isLoading && allProducts.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#080C14" />
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }}>
          <View style={styles.splashIconRing}>
            <ShoppingCart size={40} color="#38BDF8" />
          </View>
          <Text style={[styles.brandTitle, { marginTop: 16, fontSize: 18 }]}>Loading live prices…</Text>
          <Text style={{ color: '#4B5563', marginTop: 8, textAlign: 'center', fontSize: 12 }}>
            Fetching prices from Swiggy · Blinkit · Zepto · BigBasket
          </Text>
          {fetchError && (
            <View style={{ marginTop: 24, padding: 16, backgroundColor: 'rgba(239,68,68,0.08)', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(239,68,68,0.2)' }}>
              <Text style={{ color: '#EF4444', fontSize: 12, textAlign: 'center' }}>{fetchError}</Text>
              <Text style={{ color: '#6B7280', fontSize: 11, textAlign: 'center', marginTop: 6 }}>
                Start the backend: cd backend && node server.js
              </Text>
              <TouchableOpacity
                onPress={() => loadProducts()}
                style={{ marginTop: 12, backgroundColor: '#38BDF8', borderRadius: 10, paddingVertical: 10, alignItems: 'center' }}
              >
                <Text style={{ color: '#0B0F19', fontWeight: '800', fontSize: 13 }}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#080C14" />

      {/* ─── HEADER ─── */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.brandTitle}>SmartCart 🛒</Text>
            <View style={styles.headerSubRow}>
              <Flame size={11} color="#F59E0B" />
              <Text style={styles.brandSubtitle}> Flash deals end in </Text>
              <Text style={styles.flashTimer}>{flashTimer}</Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            {/* Savings Badge */}
            {totalSaved > 0 && (
              <View style={styles.savedBadge}>
                <Award size={12} color="#10B981" />
                <Text style={styles.savedBadgeText}>₹{totalSaved} saved</Text>
              </View>
            )}

            {/* Location */}
            <TouchableOpacity style={styles.pincodeSelector} onPress={() => setIsPincodeModalVisible(true)}>
              <MapPin size={13} color="#38BDF8" />
              <Text style={styles.pincodeText}>{selectedPincode.code}</Text>
              <ChevronDown size={11} color="#94A3B8" />
            </TouchableOpacity>

            {/* Profile */}
            <TouchableOpacity
              style={styles.profileAvatarBtn}
              onPress={() => setIsProfileVisible(true)}
            >
              <User size={15} color="#38BDF8" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Search */}
        <View style={styles.searchContainer}>
          <Search size={16} color="#94A3B8" style={{ marginRight: 8 }} />
          <TextInput
            placeholder="Search milk, apples, chips..."
            placeholderTextColor="#4B5563"
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <X size={16} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        numColumns={2}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        refreshing={isRefreshing}
        onRefresh={onRefresh}
        ListHeaderComponent={
          <>
            {/* ─── CATEGORY PILLS ─── */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryRow}>
              {['All', '🥦 Fruits & Veg', '🥛 Dairy & Bread', '🍟 Snacks', '🌾 Staples', '🥤 Beverages'].map((cat, idx) => {
                const key = cat.includes('&') || cat === 'All' ? cat : cat.split(' ').slice(1).join(' ');
                const catKey = cat === 'All' ? 'All'
                  : cat.includes('Fruits') ? 'Fruits & Vegetables'
                  : cat.includes('Dairy') ? 'Dairy & Bread'
                  : cat.includes('Snacks') ? 'Snacks & Munchies'
                  : cat.includes('Staples') ? 'Staples & Dals'
                  : 'Beverages';
                const isActive = selectedCategory === catKey;
                return (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => setSelectedCategory(catKey)}
                    style={[styles.categoryPill, isActive && styles.categoryPillActive]}
                  >
                    <Text style={[styles.categoryText, isActive && styles.categoryTextActive]}>{cat}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* ─── FLASH DEALS CAROUSEL ─── */}
            {selectedCategory === 'All' && searchQuery === '' && (
              <View style={styles.flashSection}>
                <View style={styles.sectionTitleRow}>
                  <Flame size={16} color="#F59E0B" />
                  <Text style={styles.sectionTitle}> Flash Deals</Text>
                  <View style={styles.timerBadge}>
                    <Clock size={10} color="#F59E0B" />
                    <Text style={styles.timerBadgeText}> {flashTimer}</Text>
                  </View>
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {flashDealItems.map((fd, idx) => {
                    if (!fd.product) return null;
                    const best = getBestDeal(fd.product);
                    return (
                      <FadeCard key={fd.productId} delay={idx * 80}>
                        <TouchableOpacity
                          style={[styles.flashCard, { borderColor: (fd.accent ?? '#38BDF8') + '55' }]}
                          onPress={() => setSelectedProduct(fd.product!)}
                          activeOpacity={0.85}
                        >
                          <Image source={{ uri: fd.product.image }} style={styles.flashCardImage} />
                          <View style={[styles.flashTag, { backgroundColor: (fd.accent ?? '#38BDF8') + '22' }]}>
                            <Flame size={9} color={fd.accent ?? '#38BDF8'} />
                            <Text style={[styles.flashTagText, { color: fd.accent ?? '#38BDF8' }]}> {fd.tag}</Text>
                          </View>
                          <Text style={styles.flashName} numberOfLines={1}>{fd.product.name}</Text>
                          <View style={styles.flashBottom}>
                            <Text style={styles.flashPrice}>₹{Math.round(best.price * (1 - fd.discountPercent / 100))}</Text>
                            <View style={[styles.flashDiscount, { backgroundColor: fd.accent ?? '#38BDF8' }]}>
                              <Text style={styles.flashDiscountText}>{fd.discountPercent}% OFF</Text>
                            </View>
                          </View>
                        </TouchableOpacity>
                      </FadeCard>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* ─── STORE LEGEND STRIP ─── */}
            {selectedCategory === 'All' && searchQuery === '' && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.storeLegend}>
                {Object.values(STORES).map((s) => (
                  <View key={s.id} style={styles.storeLegendItem}>
                    <View style={[styles.storeDot, { backgroundColor: s.color }]} />
                    <Text style={styles.storeLegendText}>{s.name}</Text>
                  </View>
                ))}
                <Text style={styles.storeLegendHint}>  · tap a product to compare</Text>
              </ScrollView>
            )}

            {/* ─── PRODUCT GRID HEADER ─── */}
            <View style={styles.gridHeader}>
              <Text style={styles.gridHeaderText}>
                {items.length} products{isLoading ? ' · refreshing…' : ''}
              </Text>
              <View style={styles.gridHeaderRight}>
                {lastUpdated ? (
                  <>
                    <Leaf size={11} color="#10B981" />
                    <Text style={styles.gridHeaderSub}>
                      {' '}Updated {lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </>
                ) : null}
              </View>
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <AlertTriangle size={40} color="#374151" />
            <Text style={styles.emptyText}>No products found</Text>
            <Text style={styles.emptySubtext}>Try "milk", "apple" or "chips"</Text>
          </View>
        }
        renderItem={({ item, index }) => {
          const bestDeal = getBestDeal(item);
          const cartCount = getCartCount(item.id);
          const isWished = wishlist.has(item.id);
          const prices = Object.values(item.stores).map((s) => s.price);
          const sparkData = Object.values(item.stores).map((s) => s.price);
          const savings = Math.round(((Math.max(...prices) - bestDeal.price) / Math.max(...prices)) * 100);

          return (
            <FadeCard delay={Math.min(index * 40, 300)} style={styles.productCardWrapper}>
              <TouchableOpacity
                style={[styles.productCard, cartCount > 0 && styles.productCardInCart]}
                onPress={() => setSelectedProduct(item)}
                activeOpacity={0.88}
              >
                {/* Wishlist button */}
                <TouchableOpacity style={styles.wishBtn} onPress={() => toggleWishlist(item.id)}>
                  <Heart
                    size={14}
                    color={isWished ? '#F43F5E' : '#475569'}
                    fill={isWished ? '#F43F5E' : 'transparent'}
                  />
                </TouchableOpacity>

                {/* Savings ribbon */}
                {savings >= 10 && (
                  <View style={[styles.savingsRibbon, { backgroundColor: bestDeal.color }]}>
                    <Text style={styles.savingsRibbonText}>{savings}% off</Text>
                  </View>
                )}

                <Image source={{ uri: item.image }} style={styles.productImage} resizeMode="cover" />

                <View style={styles.productInfo}>
                  <Text style={styles.productBrand}>{item.brand}</Text>
                  <Text style={styles.productName} numberOfLines={2}>{item.name}</Text>
                  <Text style={styles.productQty}>{item.quantity}</Text>

                  {/* Mini sparkline + best price */}
                  <View style={styles.priceSparkRow}>
                    <View>
                      <Text style={styles.bestPriceLabel}>Best price</Text>
                      <Text style={[styles.bestPrice, { color: bestDeal.color }]}>₹{bestDeal.price}</Text>
                    </View>
                    <Sparkline data={sparkData} color={bestDeal.color} />
                  </View>

                  {/* Store price dots */}
                  <View style={styles.storeDots}>
                    {Object.entries(item.stores).map(([storeId, d]) => (
                      <View
                        key={storeId}
                        style={[
                          styles.storePriceDot,
                          {
                            backgroundColor: STORES[storeId].color,
                            opacity: d.inStock ? 1 : 0.28,
                          },
                        ]}
                      />
                    ))}
                    <Text style={styles.storeRangeText}>
                      ₹{Math.min(...prices)}–₹{Math.max(...prices)}
                    </Text>
                  </View>

                  {/* Add/Stepper */}
                  {cartCount > 0 ? (
                    <View style={styles.stepper}>
                      <TouchableOpacity style={styles.stepBtn} onPress={() => removeFromCart(item.id)}>
                        <Minus size={11} color="#fff" />
                      </TouchableOpacity>
                      <Text style={styles.stepCount}>{cartCount}</Text>
                      <TouchableOpacity style={styles.stepBtn} onPress={() => addToCart(item)}>
                        <Plus size={11} color="#fff" />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity style={styles.addBtn} onPress={() => addToCart(item)}>
                      <Plus size={12} color="#0B0F19" style={{ marginRight: 2 }} />
                      <Text style={styles.addBtnText}>Add</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </TouchableOpacity>
            </FadeCard>
          );
        }}
      />

      {/* ─── FLOATING CART FAB ─── */}
      {totalCartItems > 0 && (
        <PulsingView style={styles.fabWrapper}>
          <TouchableOpacity style={styles.cartFab} onPress={() => setIsCartModalVisible(true)} activeOpacity={0.88}>
            <ShoppingCart size={20} color="#0B0F19" />
            <View style={styles.fabBadge}>
              <Text style={styles.fabBadgeText}>{totalCartItems}</Text>
            </View>
            <Text style={styles.fabLabel}>Compare & Optimize</Text>
            <View style={styles.fabPrice}>
              <Sparkles size={11} color="#0B0F19" />
              <Text style={styles.fabPriceText}> ₹{cartTotal}</Text>
            </View>
          </TouchableOpacity>
        </PulsingView>
      )}

      {/* ═══════════════════════════════════════════ */}
      {/* ─── PROFILE MODAL ─── */}
      <Modal visible={isProfileVisible} animationType="slide" transparent onRequestClose={() => setIsProfileVisible(false)}>
        <View style={styles.overlay}>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setIsProfileVisible(false)} />
          <View style={[styles.sheet, { maxHeight: SCREEN_HEIGHT * 0.88 }]}>
            <View style={styles.sheetHandle} />

            {/* Profile hero */}
            <View style={styles.profileHero}>
              <View style={styles.profileAvatarRing}>
                <View style={styles.profileAvatar}>
                  <User size={36} color="#38BDF8" />
                </View>
              </View>
              <Text style={styles.profileName}>Shivam Singhal</Text>
              <View style={styles.profileBadgeRow}>
                <ShieldCheck size={13} color="#10B981" />
                <Text style={styles.profileBadgeText}> SmartSaver Member</Text>
              </View>
              <Text style={styles.profileLocation}>
                <MapPin size={11} color="#94A3B8" /> {selectedPincode.city} · {selectedPincode.code}
              </Text>
            </View>

            {/* Stats row */}
            <View style={styles.profileStats}>
              <View style={styles.profileStatCard}>
                <Text style={styles.profileStatValue}>₹{totalSaved}</Text>
                <Text style={styles.profileStatLabel}>Total Saved</Text>
              </View>
              <View style={[styles.profileStatCard, styles.profileStatCardMid]}>
                <Text style={styles.profileStatValue}>{wishlist.size}</Text>
                <Text style={styles.profileStatLabel}>Wishlist</Text>
              </View>
              <View style={styles.profileStatCard}>
                <Text style={styles.profileStatValue}>{cart.length}</Text>
                <Text style={styles.profileStatLabel}>In Cart</Text>
              </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
              {/* Wishlist preview */}
              {wishlist.size > 0 && (
                <View style={styles.profileSection}>
                  <View style={styles.profileSectionHeader}>
                    <Heart size={14} color="#F43F5E" />
                    <Text style={styles.profileSectionTitle}> My Wishlist</Text>
                    <Text style={styles.profileSectionCount}>{wishlist.size} items</Text>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {allProducts.filter(p => wishlist.has(p.id)).map(p => {
                      const best = getBestDeal(p);
                      return (
                        <TouchableOpacity
                          key={p.id}
                          style={styles.profileWishCard}
                          onPress={() => { setIsProfileVisible(false); setSelectedProduct(p); }}
                        >
                          <Image source={{ uri: p.image }} style={styles.profileWishImg} />
                          <Text style={styles.profileWishName} numberOfLines={1}>{p.name}</Text>
                          <Text style={[styles.profileWishPrice, { color: best.color }]}>₹{best.price}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              {/* Savings breakdown */}
              <View style={styles.profileSection}>
                <View style={styles.profileSectionHeader}>
                  <BarChart2 size={14} color="#38BDF8" />
                  <Text style={styles.profileSectionTitle}> Savings Summary</Text>
                </View>
                <View style={styles.savingsCard}>
                  <View style={styles.savingsRow}>
                    <Text style={styles.savingsRowLabel}>Lifetime Savings</Text>
                    <Text style={styles.savingsRowValue}>₹{totalSaved}</Text>
                  </View>
                  <View style={styles.savingsRow}>
                    <Text style={styles.savingsRowLabel}>Preferred Store</Text>
                    <Text style={styles.savingsRowValue}>Blinkit 🟡</Text>
                  </View>
                  <View style={styles.savingsRow}>
                    <Text style={styles.savingsRowLabel}>Current Location</Text>
                    <Text style={styles.savingsRowValue}>{selectedPincode.city}</Text>
                  </View>
                  <View style={styles.savingsRow}>
                    <Text style={styles.savingsRowLabel}>Data Source</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981', marginRight: 4 }} />
                      <Text style={[styles.savingsRowValue, { color: '#10B981' }]}>Live · Blinkit</Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* Settings rows */}
              <View style={styles.profileSection}>
                <View style={styles.profileSectionHeader}>
                  <Settings size={14} color="#94A3B8" />
                  <Text style={styles.profileSectionTitle}> Preferences</Text>
                </View>
                {[
                  { icon: <Bell size={16} color="#38BDF8" />, label: 'Price Drop Alerts', sub: 'Get notified when wishlist items drop' },
                  { icon: <Package size={16} color="#A78BFA" />, label: 'Default Store', sub: 'Auto-select best store at checkout' },
                  { icon: <Gift size={16} color="#F59E0B" />, label: 'Flash Deal Alerts', sub: 'Never miss a flash deal' },
                  { icon: <MapPin size={16} color="#10B981" />, label: 'Delivery Address', sub: selectedPincode.city + ' · ' + selectedPincode.code },
                ].map((row, i) => (
                  <TouchableOpacity key={i} style={styles.settingsRow}>
                    <View style={styles.settingsRowIcon}>{row.icon}</View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.settingsRowLabel}>{row.label}</Text>
                      <Text style={styles.settingsRowSub}>{row.sub}</Text>
                    </View>
                    <ChevronRight size={14} color="#374151" />
                  </TouchableOpacity>
                ))}
              </View>

              {/* Sign out */}
              <TouchableOpacity
                style={styles.signOutBtn}
                onPress={() => {
                  setIsProfileVisible(false);
                  Alert.alert('Signed Out', 'Your session has been cleared.');
                }}
              >
                <LogOut size={15} color="#EF4444" />
                <Text style={styles.signOutText}> Sign Out</Text>
              </TouchableOpacity>

              <View style={{ height: 32 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ═══════════════════════════════════════════ */}
      {/* ─── PINCODE MODAL ─── */}
      <Modal visible={isPincodeModalVisible} animationType="slide" transparent onRequestClose={() => setIsPincodeModalVisible(false)}>
        <View style={styles.overlay}>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setIsPincodeModalVisible(false)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>📍 Select Delivery Location</Text>
            <Text style={styles.sheetSub}>Prices vary by region</Text>
            {PINCODES.map((pin) => (
              <TouchableOpacity
                key={pin.code}
                style={[styles.pinOption, selectedPincode.code === pin.code && styles.pinOptionActive]}
                onPress={() => { setSelectedPincode(pin); setIsPincodeModalVisible(false); }}
              >
                <View>
                  <Text style={styles.pinCode}>{pin.code}</Text>
                  <Text style={styles.pinCity}>{pin.city}</Text>
                </View>
                {selectedPincode.code === pin.code && <Check size={18} color="#10B981" />}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* ─── PRODUCT DETAIL MODAL ─── */}
      <Modal visible={selectedProduct !== null} animationType="slide" transparent onRequestClose={() => setSelectedProduct(null)}>
        <View style={styles.overlay}>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setSelectedProduct(null)} />
          {selectedProduct && (
            <View style={[styles.sheet, styles.productSheet]}>
              <View style={styles.sheetHandle} />

              {/* Product hero image */}
              <Image source={{ uri: selectedProduct.image }} style={styles.detailHeroImage} resizeMode="cover" />

              <ScrollView showsVerticalScrollIndicator={false}>
                {/* Header */}
                <View style={styles.detailHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.detailBrand}>{selectedProduct.brand}</Text>
                    <Text style={styles.detailName}>{selectedProduct.name}</Text>
                    <Text style={styles.detailQty}>{selectedProduct.quantity}</Text>
                  </View>
                  <TouchableOpacity onPress={() => toggleWishlist(selectedProduct.id)} style={styles.detailWish}>
                    <Heart
                      size={20}
                      color={wishlist.has(selectedProduct.id) ? '#F43F5E' : '#475569'}
                      fill={wishlist.has(selectedProduct.id) ? '#F43F5E' : 'transparent'}
                    />
                  </TouchableOpacity>
                </View>

                {/* Store Price Comparison */}
                <Text style={styles.sectionLabel}>STORE PRICE COMPARISON</Text>
                {Object.entries(selectedProduct.stores)
                  .sort(([, a], [, b]) => a.price - b.price)
                  .map(([storeId, d], idx) => {
                    const store = STORES[storeId];
                    const discount = Math.round(((d.originalPrice - d.price) / d.originalPrice) * 100);
                    const isBest = idx === 0 && d.inStock;
                    return (
                      <View key={storeId} style={[styles.storeRow, isBest && styles.storeRowBest]}>
                        <View style={[styles.storeBar, { backgroundColor: store.color }]} />
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Text style={styles.storeName}>{store.fullName}</Text>
                            {isBest && (
                              <View style={styles.bestTag}>
                                <Star size={8} color="#F59E0B" fill="#F59E0B" />
                                <Text style={styles.bestTagText}> BEST</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.storeDelivery}>⚡ {d.deliveryTime}</Text>
                        </View>
                        {d.inStock ? (
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text style={[styles.storePrice, isBest && { color: store.color }]}>₹{d.price}</Text>
                            <Text style={styles.storeOrigPrice}>₹{d.originalPrice}</Text>
                            <View style={[styles.discBadge, { backgroundColor: store.color + '33' }]}>
                              <Text style={[styles.discText, { color: store.color }]}>{discount}% OFF</Text>
                            </View>
                          </View>
                        ) : (
                          <Text style={styles.outStock}>Out of stock</Text>
                        )}
                      </View>
                    );
                  })}

                {/* 7-day price trends (live from backend for best store) */}
                <Text style={[styles.sectionLabel, { marginTop: 16 }]}>7-DAY PRICE TRENDS</Text>
                <View style={styles.trendBox}>
                  {productHistory.length === 0 ? (
                    <Text style={{ color: '#4B5563', fontSize: 12, textAlign: 'center', padding: 12 }}>Loading history…</Text>
                  ) : (() => {
                    const prices = productHistory.map((h) => h.price);
                    const maxP = Math.max(...prices);
                    const minP = Math.min(...prices);
                    const bestStore = (() => {
                      let b = '';
                      let lo = Infinity;
                      for (const [k, d] of Object.entries(selectedProduct.stores)) {
                        if (d.inStock && d.price < lo) { lo = d.price; b = k; }
                      }
                      if (!b) {
                        for (const [k, d] of Object.entries(selectedProduct.stores)) {
                          if (d.price < lo) { lo = d.price; b = k; }
                        }
                      }
                      return b;
                    })();
                    const store = STORES[bestStore];
                    return (
                      <View style={styles.trendRow}>
                        <Text style={[styles.trendLabel, { color: store?.color ?? '#38BDF8' }]}>{store?.name ?? 'Best'}</Text>
                        <View style={styles.trendBars}>
                          {productHistory.map((h, i) => {
                            const pct = (h.price - minP) / (maxP - minP || 1);
                            return (
                              <View key={i} style={styles.trendBarCol}>
                                <View style={[styles.trendBar, { height: Math.max(pct * 32, 4), backgroundColor: store?.color ?? '#38BDF8' }]} />
                                <Text style={styles.trendDay}>{h.day.slice(0, 1)}</Text>
                              </View>
                            );
                          })}
                        </View>
                        <Text style={styles.trendRange}>₹{minP}–₹{maxP}</Text>
                      </View>
                    );
                  })()}
                </View>

                <View style={{ height: 100 }} />
              </ScrollView>

              {/* Detail Footer */}
              <View style={styles.detailFooter}>
                {getCartCount(selectedProduct.id) > 0 ? (
                  <View style={styles.detailStepper}>
                    <TouchableOpacity style={styles.detailStepBtn} onPress={() => removeFromCart(selectedProduct.id)}>
                      <Minus size={16} color="#fff" />
                    </TouchableOpacity>
                    <Text style={styles.detailStepCount}>{getCartCount(selectedProduct.id)} in cart</Text>
                    <TouchableOpacity style={styles.detailStepBtn} onPress={() => addToCart(selectedProduct)}>
                      <Plus size={16} color="#fff" />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity style={styles.detailAddBtn} onPress={() => addToCart(selectedProduct)}>
                    <ShoppingCart size={16} color="#0B0F19" style={{ marginRight: 6 }} />
                    <Text style={styles.detailAddText}>Add to Compare Cart</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* ─── SMART OPTIMIZER MODAL ─── */}
      <Modal visible={isCartModalVisible} animationType="slide" transparent={false} onRequestClose={() => setIsCartModalVisible(false)}>
        <SafeAreaView style={styles.cartScreen}>
          {/* Header */}
          <View style={styles.cartHeader}>
            <TouchableOpacity onPress={() => setIsCartModalVisible(false)}>
              <X size={22} color="#94A3B8" />
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.cartTitle}>Smart Optimizer</Text>
              <Text style={styles.cartSub}>{cart.length} items · comparing 4 stores</Text>
            </View>
            {orderSavings > 0 && (
              <View style={styles.savingsPill}>
                <Sparkles size={11} color="#10B981" />
                <Text style={styles.savingsPillText}> Save ₹{orderSavings}</Text>
              </View>
            )}
          </View>

          {/* Strategy tabs */}
          <View style={styles.stratTabs}>
            {(['single', 'split'] as const).map((s) => (
              <TouchableOpacity
                key={s}
                style={[styles.stratTab, optimizationStrategy === s && styles.stratTabActive]}
                onPress={() => setOptimizationStrategy(s)}
              >
                {s === 'single' ? <Zap size={13} color={optimizationStrategy === s ? '#38BDF8' : '#64748B'} /> : <Sparkles size={13} color={optimizationStrategy === s ? '#38BDF8' : '#64748B'} />}
                <Text style={[styles.stratTabText, optimizationStrategy === s && styles.stratTabTextActive]}>
                  {s === 'single' ? ' Single Store' : ' Split Cart'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <ScrollView style={{ flex: 1, paddingHorizontal: 16 }} contentContainerStyle={{ paddingBottom: 120 }}>
            {optimizationStrategy === 'single' ? (
              <>
                <Text style={styles.sectionLabel}>RANKED BY TOTAL COST</Text>
                {singleStoreResults.sort((a, b) => a.grandTotal - b.grandTotal).map((res, rank) => {
                  const config = STORES[res.storeId];
                  const isBest = rank === 0;
                  return (
                    <View key={res.storeId} style={[styles.singleCard, isBest && styles.singleCardBest]}>
                      <View style={styles.singleCardHeader}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <View style={[styles.storeBar, { backgroundColor: config.color, height: 32 }]} />
                          <View style={{ marginLeft: 10 }}>
                            <Text style={styles.singleStoreName}>{config.fullName}</Text>
                            <Text style={styles.singleDelivery}>⚡ {res.deliveryTime}</Text>
                          </View>
                        </View>
                        {isBest ? (
                          <View style={styles.rankBadgeBest}>
                            <Text style={styles.rankBadgeBestText}>CHEAPEST 🏆</Text>
                          </View>
                        ) : (
                          <View style={styles.rankBadge}>
                            <Text style={styles.rankBadgeText}>#{rank + 1}</Text>
                          </View>
                        )}
                      </View>

                      <View style={styles.singleCardGrid}>
                        <View style={styles.singleCardGridItem}>
                          <Text style={styles.gridLabel}>Subtotal</Text>
                          <Text style={styles.gridVal}>₹{res.itemsSubtotal}</Text>
                        </View>
                        <View style={styles.singleCardGridItem}>
                          <Text style={styles.gridLabel}>Delivery</Text>
                          <Text style={styles.gridVal}>₹{res.deliveryFee}</Text>
                        </View>
                        <View style={styles.singleCardGridItem}>
                          <Text style={styles.gridLabel}>Platform fee</Text>
                          <Text style={styles.gridVal}>₹{res.platformFee}</Text>
                        </View>
                        <View style={[styles.singleCardGridItem, { alignItems: 'flex-end' }]}>
                          <Text style={styles.gridLabel}>Total</Text>
                          <Text style={[styles.gridValBig, isBest && { color: '#10B981' }]}>₹{res.grandTotal}</Text>
                        </View>
                      </View>

                      <View style={styles.stockRow}>
                        <Info size={11} color="#64748B" />
                        <Text style={styles.stockText}> {res.inStockCount}/{res.totalItemsCount} items in stock</Text>
                      </View>
                    </View>
                  );
                })}
              </>
            ) : (
              <>
                <Text style={styles.sectionLabel}>CHEAPEST SPLIT ACROSS STORES</Text>
                {Object.values(splitCartResults.allocations).map((alloc) => {
                  const store = STORES[alloc.storeId];
                  return (
                    <View key={alloc.storeId} style={styles.splitGroup}>
                      <View style={styles.splitGroupHeader}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <View style={[styles.storeBar, { backgroundColor: store.color }]} />
                          <Text style={styles.splitStoreName}>{store.fullName}</Text>
                        </View>
                        <Text style={[styles.splitStoreTotal, { color: store.color }]}>₹{alloc.grandTotal}</Text>
                      </View>
                      {alloc.items.map(({ product, quantity, totalItemPrice }) => (
                        <View key={product.id} style={styles.splitItem}>
                          <Image source={{ uri: product.image }} style={styles.splitItemImg} />
                          <View style={{ flex: 1, marginLeft: 8 }}>
                            <Text style={styles.splitItemName}>{product.name}</Text>
                            <Text style={styles.splitItemQty}>×{quantity} · {product.quantity}</Text>
                          </View>
                          <Text style={styles.splitItemPrice}>₹{totalItemPrice}</Text>
                        </View>
                      ))}
                    </View>
                  );
                })}
                <View style={styles.splitSummary}>
                  <View style={styles.splitSummaryRow}>
                    <Text style={styles.splitSummaryLabel}>Items subtotal</Text>
                    <Text style={styles.splitSummaryVal}>₹{splitCartResults.itemsSubtotal}</Text>
                  </View>
                  <View style={styles.splitSummaryRow}>
                    <Text style={styles.splitSummaryLabel}>All delivery & platform fees</Text>
                    <Text style={styles.splitSummaryVal}>₹{splitCartResults.totalFees}</Text>
                  </View>
                  <View style={[styles.splitSummaryRow, styles.splitTotalRow]}>
                    <Text style={styles.splitTotalLabel}>Cheapest possible total</Text>
                    <Text style={styles.splitTotalVal}>₹{splitCartResults.grandTotal}</Text>
                  </View>
                  <Text style={styles.splitNote}>⚠️ You will receive {Object.keys(splitCartResults.allocations).length} separate deliveries.</Text>
                </View>
              </>
            )}

            {/* Cart items management */}
            <Text style={[styles.sectionLabel, { marginTop: 20 }]}>MANAGE CART ({cart.length} items)</Text>
            {cart.map(({ product, quantity }) => (
              <View key={product.id} style={styles.cartItem}>
                <Image source={{ uri: product.image }} style={styles.cartItemImg} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.cartItemName}>{product.name}</Text>
                  <Text style={styles.cartItemBrand}>{product.brand}</Text>
                </View>
                <View style={styles.stepper}>
                  <TouchableOpacity style={styles.stepBtn} onPress={() => removeFromCart(product.id)}>
                    <Minus size={11} color="#fff" />
                  </TouchableOpacity>
                  <Text style={styles.stepCount}>{quantity}</Text>
                  <TouchableOpacity style={styles.stepBtn} onPress={() => addToCart(product)}>
                    <Plus size={11} color="#fff" />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </ScrollView>

          {/* Checkout footer */}
          <View style={styles.checkoutBar}>
            <View>
              <Text style={styles.checkoutLabel}>BEST PRICE</Text>
              <Text style={styles.checkoutTotal}>₹{cartTotal}</Text>
            </View>
            <TouchableOpacity style={styles.checkoutBtn} onPress={handleCheckout}>
              <Text style={styles.checkoutBtnText}>Place Order</Text>
              <Zap size={15} color="#0B0F19" style={{ marginLeft: 4 }} />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

// ═══════════════════ STYLES ═══════════════════
const styles = StyleSheet.create({
  // Splash
  splash: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#080C14',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
    paddingHorizontal: 32,
  },
  splashIconRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(56,189,248,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(56,189,248,0.3)',
    marginBottom: 16,
  },
  splashTitle: {
    fontSize: 36,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.5,
  },
  splashTagline: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 22,
    marginTop: 20,
  },

  // Container
  container: { flex: 1, backgroundColor: '#080C14' },

  // Header
  header: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 8 : 4,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#111827',
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  brandTitle: { fontSize: 20, fontWeight: '800', color: '#ffffff' },
  headerSubRow: { flexDirection: 'row', alignItems: 'center', marginTop: 1 },
  brandSubtitle: { fontSize: 11, color: '#6B7280' },
  flashTimer: { fontSize: 11, color: '#F59E0B', fontWeight: '700' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  savedBadge: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(16,185,129,0.1)', borderRadius: 12,
    paddingHorizontal: 8, paddingVertical: 3,
    borderWidth: 1, borderColor: 'rgba(16,185,129,0.25)',
  },
  savedBadgeText: { fontSize: 10, color: '#10B981', fontWeight: '700', marginLeft: 3 },
  pincodeSelector: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 16,
    paddingHorizontal: 8, paddingVertical: 5,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)',
  },
  pincodeText: { fontSize: 11, fontWeight: 'bold', color: '#38BDF8' },
  searchContainer: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#111827', borderRadius: 12, paddingHorizontal: 12, height: 40,
  },
  searchInput: { flex: 1, color: '#ffffff', fontSize: 13 },

  // Category
  categoryRow: { paddingHorizontal: 16, paddingVertical: 10 },
  categoryPill: {
    paddingVertical: 5, paddingHorizontal: 12, borderRadius: 20, marginRight: 8,
    backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)',
  },
  categoryPillActive: { backgroundColor: '#38BDF8', borderColor: '#38BDF8' },
  categoryText: { color: '#9CA3AF', fontSize: 12, fontWeight: '500' },
  categoryTextActive: { color: '#0B0F19', fontWeight: '700' },

  // Flash deals
  flashSection: { paddingHorizontal: 16, marginBottom: 4 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  timerBadge: {
    flexDirection: 'row', alignItems: 'center', marginLeft: 8,
    backgroundColor: 'rgba(245,158,11,0.12)', borderRadius: 10,
    paddingHorizontal: 7, paddingVertical: 2,
    borderWidth: 1, borderColor: 'rgba(245,158,11,0.25)',
  },
  timerBadgeText: { fontSize: 10, color: '#F59E0B', fontWeight: '700' },
  flashCard: {
    width: 140, marginRight: 12, borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderWidth: 1, overflow: 'hidden',
  },
  flashCardImage: { width: '100%', height: 90, backgroundColor: '#1E293B' },
  flashTag: {
    flexDirection: 'row', alignItems: 'center', margin: 6, alignSelf: 'flex-start',
    borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2,
  },
  flashTagText: { fontSize: 9, fontWeight: '700' },
  flashName: { fontSize: 11, fontWeight: '600', color: '#e2e8f0', paddingHorizontal: 8 },
  flashBottom: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 8, paddingVertical: 8,
  },
  flashPrice: { fontSize: 14, fontWeight: '800', color: '#ffffff' },
  flashDiscount: { borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 },
  flashDiscountText: { fontSize: 9, color: '#0B0F19', fontWeight: '800' },

  // Store legend
  storeLegend: { paddingHorizontal: 16, marginBottom: 4 },
  storeLegendItem: { flexDirection: 'row', alignItems: 'center', marginRight: 12 },
  storeDot: { width: 6, height: 6, borderRadius: 3, marginRight: 4 },
  storeLegendText: { fontSize: 10, color: '#6B7280' },
  storeLegendHint: { fontSize: 10, color: '#374151' },

  // Grid header
  gridHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingBottom: 8,
  },
  gridHeaderText: { fontSize: 12, color: '#6B7280', fontWeight: '600' },
  gridHeaderRight: { flexDirection: 'row', alignItems: 'center' },
  gridHeaderSub: { fontSize: 11, color: '#10B981' },

  // Product list
  listContent: { paddingHorizontal: 12, paddingBottom: 100 },

  // Product card
  productCardWrapper: { width: CARD_WIDTH, margin: 6 },
  productCard: {
    backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', overflow: 'hidden',
  },
  productCardInCart: { borderColor: 'rgba(56,189,248,0.3)' },
  wishBtn: { position: 'absolute', top: 6, left: 6, zIndex: 10, padding: 4 },
  savingsRibbon: {
    position: 'absolute', top: 8, right: -1, zIndex: 10,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4,
  },
  savingsRibbonText: { fontSize: 8, fontWeight: '800', color: '#0B0F19' },
  productImage: { width: '100%', height: 108, backgroundColor: '#1E293B' },
  productInfo: { padding: 8 },
  productBrand: { fontSize: 9, color: '#38BDF8', fontWeight: '700', textTransform: 'uppercase' },
  productName: { fontSize: 12, fontWeight: '600', color: '#ffffff', marginTop: 1, minHeight: 30 },
  productQty: { fontSize: 10, color: '#6B7280', marginTop: 1 },
  priceSparkRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 6 },
  bestPriceLabel: { fontSize: 9, color: '#6B7280' },
  bestPrice: { fontSize: 15, fontWeight: '800' },
  storeDots: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  storePriceDot: { width: 5, height: 5, borderRadius: 3, marginRight: 3 },
  storeRangeText: { fontSize: 9, color: '#4B5563', marginLeft: 2 },

  // Add / Stepper
  stepper: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#1D4ED8', borderRadius: 8, marginTop: 8, paddingHorizontal: 2, height: 28,
  },
  stepBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  stepCount: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#ffffff', borderRadius: 8, marginTop: 8, height: 28,
  },
  addBtnText: { color: '#0B0F19', fontWeight: '800', fontSize: 12 },

  // FAB
  fabWrapper: { position: 'absolute', bottom: 24, left: 16, right: 16 },
  cartFab: {
    backgroundColor: '#38BDF8', borderRadius: 24, flexDirection: 'row', alignItems: 'center',
    paddingVertical: 11, paddingHorizontal: 16,
    shadowColor: '#38BDF8', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 10, elevation: 10,
  },
  fabBadge: {
    backgroundColor: '#0B0F19', borderRadius: 10, paddingHorizontal: 5, paddingVertical: 1, marginLeft: 6,
  },
  fabBadgeText: { color: '#38BDF8', fontSize: 10, fontWeight: '800' },
  fabLabel: { flex: 1, color: '#0B0F19', fontWeight: '800', fontSize: 14, marginLeft: 8 },
  fabPrice: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4,
  },
  fabPriceText: { color: '#0B0F19', fontWeight: '800', fontSize: 13 },

  // Empty
  emptyContainer: { flex: 1, alignItems: 'center', paddingTop: 60 },
  emptyText: { fontSize: 16, fontWeight: 'bold', color: '#ffffff', marginTop: 12 },
  emptySubtext: { fontSize: 12, color: '#4B5563', marginTop: 4 },

  // Modals shared
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#0F172A', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingBottom: 32, maxHeight: SCREEN_HEIGHT * 0.88,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)',
  },
  sheetHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: '#1E293B', alignSelf: 'center', marginTop: 10, marginBottom: 16 },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: '#ffffff', marginBottom: 4 },
  sheetSub: { fontSize: 12, color: '#6B7280', marginBottom: 14 },

  // Pincode options
  pinOption: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.02)',
    marginBottom: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.04)',
  },
  pinOptionActive: { borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.04)' },
  pinCode: { fontSize: 14, fontWeight: 'bold', color: '#ffffff' },
  pinCity: { fontSize: 12, color: '#94A3B8', marginTop: 2 },

  // Product detail sheet
  productSheet: { maxHeight: SCREEN_HEIGHT * 0.93, paddingHorizontal: 0 },
  detailHeroImage: { width: '100%', height: 180, backgroundColor: '#1E293B' },
  detailHeader: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 14,
  },
  detailBrand: { fontSize: 11, color: '#38BDF8', fontWeight: '700', textTransform: 'uppercase' },
  detailName: { fontSize: 18, fontWeight: '800', color: '#ffffff', marginTop: 2 },
  detailQty: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  detailWish: { padding: 6 },
  sectionLabel: {
    fontSize: 10, fontWeight: '800', color: '#4B5563', letterSpacing: 1.2,
    textTransform: 'uppercase', paddingHorizontal: 20, marginTop: 14, marginBottom: 8,
  },
  storeRow: {
    flexDirection: 'row', alignItems: 'center', marginHorizontal: 20, marginBottom: 8,
    backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 14,
    padding: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.04)',
  },
  storeRowBest: { borderColor: 'rgba(56,189,248,0.25)', backgroundColor: 'rgba(56,189,248,0.03)' },
  storeBar: { width: 5, height: 24, borderRadius: 3, marginRight: 10 },
  storeName: { fontSize: 13, fontWeight: '700', color: '#ffffff' },
  bestTag: {
    flexDirection: 'row', alignItems: 'center', marginLeft: 6,
    backgroundColor: 'rgba(245,158,11,0.12)', borderRadius: 5,
    paddingHorizontal: 5, paddingVertical: 1,
  },
  bestTagText: { fontSize: 8, color: '#F59E0B', fontWeight: '800' },
  storeDelivery: { fontSize: 10, color: '#6B7280', marginTop: 2 },
  storePrice: { fontSize: 15, fontWeight: '800', color: '#ffffff' },
  storeOrigPrice: { fontSize: 10, color: '#4B5563', textDecorationLine: 'line-through' },
  discBadge: { borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1, marginTop: 2, alignSelf: 'flex-end' },
  discText: { fontSize: 9, fontWeight: '700' },
  outStock: { color: '#EF4444', fontSize: 12, fontWeight: '700' },

  // Trend
  trendBox: {
    marginHorizontal: 20, backgroundColor: 'rgba(255,255,255,0.01)',
    borderRadius: 14, padding: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.04)',
  },
  trendRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 10 },
  trendLabel: { width: 64, fontSize: 10, fontWeight: '700' },
  trendBars: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', height: 36, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  trendBarCol: { alignItems: 'center' },
  trendBar: { width: 6, borderRadius: 3 },
  trendDay: { fontSize: 7, color: '#4B5563', marginTop: 2 },
  trendRange: { width: 52, fontSize: 8, color: '#6B7280', textAlign: 'right' },

  // Detail footer
  detailFooter: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#0F172A', borderTopWidth: 1, borderTopColor: '#1E293B', padding: 16,
  },
  detailStepper: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#1E293B',
    borderRadius: 14, padding: 4, justifyContent: 'space-between',
  },
  detailStepBtn: { backgroundColor: '#1D4ED8', padding: 10, borderRadius: 10 },
  detailStepCount: { color: '#ffffff', fontWeight: '700' },
  detailAddBtn: {
    backgroundColor: '#38BDF8', flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', borderRadius: 14, height: 48,
  },
  detailAddText: { color: '#0B0F19', fontWeight: '800', fontSize: 14 },

  // Cart screen
  cartScreen: { flex: 1, backgroundColor: '#080C14' },
  cartHeader: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: '#111827',
  },
  cartTitle: { fontSize: 18, fontWeight: '800', color: '#ffffff' },
  cartSub: { fontSize: 11, color: '#6B7280', marginTop: 1 },
  savingsPill: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(16,185,129,0.1)', borderRadius: 14,
    paddingHorizontal: 10, paddingVertical: 4,
    borderWidth: 1, borderColor: 'rgba(16,185,129,0.2)',
  },
  savingsPillText: { fontSize: 11, color: '#10B981', fontWeight: '700' },
  stratTabs: {
    flexDirection: 'row', backgroundColor: '#111827', borderRadius: 10,
    margin: 16, padding: 3,
  },
  stratTab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 7 },
  stratTabActive: { backgroundColor: '#0F172A' },
  stratTabText: { color: '#6B7280', fontSize: 12, fontWeight: '600' },
  stratTabTextActive: { color: '#ffffff', fontWeight: '700' },

  // Single store cards
  singleCard: {
    backgroundColor: 'rgba(255,255,255,0.01)', borderRadius: 16, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.04)', padding: 14, marginBottom: 10,
  },
  singleCardBest: { borderColor: 'rgba(16,185,129,0.3)', backgroundColor: 'rgba(16,185,129,0.02)' },
  singleCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  singleStoreName: { fontSize: 14, fontWeight: '800', color: '#ffffff' },
  singleDelivery: { fontSize: 11, color: '#6B7280', marginTop: 1 },
  rankBadge: { backgroundColor: '#1E293B', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  rankBadgeText: { color: '#94A3B8', fontSize: 11, fontWeight: '700' },
  rankBadgeBest: { backgroundColor: 'rgba(16,185,129,0.1)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: 'rgba(16,185,129,0.25)' },
  rankBadgeBestText: { color: '#10B981', fontSize: 10, fontWeight: '800' },
  singleCardGrid: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  singleCardGridItem: {},
  gridLabel: { fontSize: 9, color: '#6B7280', textTransform: 'uppercase', marginBottom: 2 },
  gridVal: { fontSize: 13, color: '#ffffff', fontWeight: '600' },
  gridValBig: { fontSize: 16, color: '#ffffff', fontWeight: '800' },
  stockRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.04)', paddingTop: 8 },
  stockText: { fontSize: 11, color: '#6B7280' },

  // Split
  splitGroup: { backgroundColor: 'rgba(255,255,255,0.01)', borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.04)', padding: 12, marginBottom: 10 },
  splitGroupHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  splitStoreName: { fontSize: 13, fontWeight: '700', color: '#ffffff', marginLeft: 8 },
  splitStoreTotal: { fontSize: 14, fontWeight: '800' },
  splitItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  splitItemImg: { width: 36, height: 36, borderRadius: 6, backgroundColor: '#1E293B' },
  splitItemName: { fontSize: 12, color: '#e2e8f0', fontWeight: '500' },
  splitItemQty: { fontSize: 10, color: '#6B7280' },
  splitItemPrice: { fontSize: 13, fontWeight: '700', color: '#ffffff' },
  splitSummary: { backgroundColor: '#0F172A', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)', marginTop: 8 },
  splitSummaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  splitSummaryLabel: { fontSize: 12, color: '#94A3B8' },
  splitSummaryVal: { fontSize: 12, color: '#ffffff' },
  splitTotalRow: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', paddingTop: 8, marginTop: 4 },
  splitTotalLabel: { fontSize: 13, fontWeight: '700', color: '#10B981' },
  splitTotalVal: { fontSize: 16, fontWeight: '800', color: '#10B981' },
  splitNote: { fontSize: 10, color: '#6B7280', marginTop: 10, fontStyle: 'italic' },

  // Cart items in optimizer
  cartItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.01)', padding: 10, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.03)' },
  cartItemImg: { width: 40, height: 40, borderRadius: 8, backgroundColor: '#1E293B' },
  cartItemName: { fontSize: 12, fontWeight: '600', color: '#ffffff' },
  cartItemBrand: { fontSize: 10, color: '#6B7280', marginTop: 1 },

  // Checkout
  checkoutBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#0F172A', borderTopWidth: 1, borderTopColor: '#111827',
    padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  checkoutLabel: { fontSize: 10, color: '#6B7280', letterSpacing: 1 },
  checkoutTotal: { fontSize: 22, fontWeight: '800', color: '#10B981', marginTop: 2 },
  checkoutBtn: {
    backgroundColor: '#10B981', paddingVertical: 12, paddingHorizontal: 24,
    borderRadius: 14, flexDirection: 'row', alignItems: 'center',
  },
  checkoutBtnText: { color: '#0B0F19', fontWeight: '800', fontSize: 15 },
});
