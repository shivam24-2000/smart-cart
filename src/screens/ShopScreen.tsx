import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight, ChevronDown, Clock, Info, MapPin, RefreshCw, Search, Sparkles, TrendingDown, WifiOff, X } from 'lucide-react-native';
import React, { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORY_META, categoryTint } from '../brand';
import { ProductRow } from '../components/ProductRow';
import { Chip, EmptyState, PressableScale, StoreBadge } from '../components/ui';
import { ProductImage } from '../components/ProductImage';
import { rupees, timeAgo } from '../lib/format';
import { bestStoreFor, priceSpread } from '../lib/optimizer';
import { CATEGORIES, STORE_IDS, STORES } from '../mockData';
import { useCartCount } from '../store/cart';
import { useCatalogStore } from '../store/catalog';
import { useCartComparison } from '../store/hooks';
import { useUi } from '../store/ui';
import { useUserStore } from '../store/user';
import { elevation, font, makeStyles, radius, space, useTheme } from '../theme';
import type { GroceryItem, StoreId } from '../types';
import { tr, trn } from '../i18n';

const LOGO = require('../../assets/logo.png');

type Sort = 'popular' | 'savings' | 'price';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'popular', label: 'Popular' },
  { value: 'savings', label: 'Biggest savings' },
  { value: 'price', label: 'Lowest price' },
];

const keyExtractor = (p: GroceryItem) => p.id;
const POPULAR_SEARCHES = ['milk', 'butter', 'atta', 'chips', 'coffee', 'dal'];

/** Every word must appear in the name, brand or category ("amul butter", "dairy milk"). */
function matches(p: GroceryItem, q: string) {
  if (!q) return true;
  const hay = `${p.name} ${p.brand} ${p.category}`.toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}

export function ShopScreen() {
  const s = useStyles();
  const t = useTheme();
  const products = useCatalogStore((st) => st.products);
  const status = useCatalogStore((st) => st.status);
  const refreshing = useCatalogStore((st) => st.refreshing);
  const openProduct = useUi((st) => st.openProduct);

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState<Sort>('popular');
  const deferredQuery = useDeferredValue(query);
  const browsing = category === 'All' && !deferredQuery.trim();
  const listRef = useRef<FlatList<GroceryItem>>(null);

  // Tapping the Shop tab again scrolls back to the top
  const scrollTopTick = useUi((st) => st.scrollTopTick);
  useEffect(() => {
    if (scrollTopTick && useUi.getState().tab === 'shop') listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, [scrollTopTick]);

  const runSearch = useCallback((term: string) => {
    setQuery(term);
    useUserStore.getState().addRecentSearch(term);
    Keyboard.dismiss();
  }, []);
  const open = useCallback((id: string) => {
    if (query.trim()) useUserStore.getState().addRecentSearch(query);
    openProduct(id);
  }, [query, openProduct]);
  const resetFilters = () => { setQuery(''); setCategory('All'); };

  const items = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    let list = products.filter((p) =>
      (category === 'All' || p.category === category) &&
      matches(p, q)
    );
    if (sort === 'savings') list = [...list].sort((a, b) => priceSpread(b).saving - priceSpread(a).saving);
    if (sort === 'price') list = [...list].sort((a, b) => priceSpread(a).min - priceSpread(b).min);
    return list;
  }, [products, deferredQuery, category, sort]);

  const renderItem = useCallback(({ item }: { item: GroceryItem }) => <ProductRow item={item} onOpen={open} />, [open]);
  const onRefresh = useCallback(() => {
    useCatalogStore.getState().load(useUserStore.getState().location.code, { refreshing: true });
  }, []);

  const heroProps = {
    query, setQuery,
    onFocus: () => setSearchFocused(true),
    onBlur: () => setSearchFocused(false),
    onSubmit: () => runSearch(query),
  };
  const showSuggestions = searchFocused && !query.trim();

  const header = (
    <View>
      <Hero {...heroProps} />
      {showSuggestions && <SearchSuggestions onPick={runSearch} />}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cats}>
        {CATEGORIES.map((c) => {
          const meta = CATEGORY_META[c] ?? CATEGORY_META.All;
          const active = category === c;
          return (
            <PressableScale key={c} onPress={() => setCategory(c)} style={s.cat} accessibilityState={{ selected: active }} accessibilityLabel={tr(meta.label)}>
              <View style={[s.catTile, { backgroundColor: categoryTint(c, t.dark) }, active && s.catTileActive]}>
                <Text style={s.catEmoji}>{meta.emoji}</Text>
              </View>
              <Text style={[s.catLabel, active && s.catLabelActive]} numberOfLines={1}>{tr(meta.label)}</Text>
            </PressableScale>
          );
        })}
      </ScrollView>

      {status === 'ready' && browsing && !showSuggestions && products.length > 0 && (
        <>
          <Leaderboard products={products} />
          <PriceGaps products={products} onOpen={open} />
        </>
      )}

      <View style={s.listHead}>
        <Text style={s.listTitle}>
          {deferredQuery.trim() ? tr('Results for “{query}”', { query: deferredQuery.trim() }) : category === 'All' ? tr('All products') : tr(CATEGORY_META[category]?.label ?? category)}
        </Text>
        <Text style={s.listCount}>{trn(items.length, '{count} item', '{count} items')}</Text>
      </View>
      <View style={s.sortRow}>
        {SORTS.map((o) => (
          <Pressable key={o.value} onPress={() => setSort(o.value)} hitSlop={6}
            style={[s.sortPill, sort === o.value && s.sortPillActive]} accessibilityState={{ selected: sort === o.value }}>
            <Text style={[s.sort, sort === o.value && s.sortActive]}>{tr(o.label)}</Text>
          </Pressable>
        ))}
      </View>
      <DataNote />
    </View>
  );

  return (
    <View style={s.screen}>
      {status === 'loading' ? (
        <View>
          <Hero {...heroProps} />
          <View style={{ paddingTop: space.lg }}>
            {[0, 1, 2].map((i) => <View key={i} style={s.skeleton} />)}
          </View>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={items}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <EmptyState
              icon={<Search size={34} color={t.primary} />}
              title={query ? tr('No results for “{query}”', { query: query.trim() }) : tr('Nothing in this category')}
              body={category !== 'All' ? tr('We only searched {category}. Try all categories, or one of these:', { category: tr(CATEGORY_META[category]?.label ?? category) }) : tr('Try one of these:')}
              action={
                <View style={{ alignItems: 'center', gap: space.md, marginTop: space.sm }}>
                  <View style={s.suggestRow}>
                    {POPULAR_SEARCHES.slice(0, 4).map((w) => <Chip key={w} label={w} active={false} onPress={() => { setCategory('All'); runSearch(w); }} />)}
                  </View>
                  {(category !== 'All' || query) && (
                    <Pressable onPress={resetFilters} hitSlop={8}><Text style={s.link}>{tr('Clear search and filters')}</Text></Pressable>
                  )}
                </View>
              }
            />
          }
          contentContainerStyle={s.list}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          refreshing={refreshing}
          onRefresh={onRefresh}
          initialNumToRender={6}
          windowSize={7}
          showsVerticalScrollIndicator={false}
        />
      )}
      <CartBar />
    </View>
  );
}

// ─── Hero header ───────────────────────────────────────────────────────────
function Hero({ query, setQuery, onFocus, onBlur, onSubmit }: {
  query: string; setQuery: (q: string) => void; onFocus: () => void; onBlur: () => void; onSubmit: () => void;
}) {
  const s = useStyles();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const location = useUserStore((st) => st.location);
  const name = useUserStore((st) => (st.session?.name || st.displayName || '').split(' ')[0]);
  const setLocationOpen = useUi((st) => st.setLocationOpen);

  return (
    <View style={s.heroWrap}>
      <LinearGradient colors={[t.heroFrom, t.heroTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, { paddingTop: insets.top + space.md }]}>
        {/* decorative circles */}
        <View style={[s.blob, { width: 220, height: 220, top: -60, right: -70 }]} />
        <View style={[s.blob, { width: 120, height: 120, bottom: 10, left: -40 }]} />

        <View style={s.heroTop}>
          <View style={s.brandRow}>
            <Image source={LOGO} style={s.logo} contentFit="cover" />
            <Text style={s.brand}>SmartCart</Text>
          </View>
          <PressableScale onPress={() => setLocationOpen(true)} style={s.locPill} accessibilityLabel={tr('Change delivery location')}>
            <MapPin size={14} color="#FFFFFF" />
            <Text style={s.locText} numberOfLines={1}>{location.code}</Text>
            <ChevronDown size={14} color="#FFFFFF" />
          </PressableScale>
        </View>

        <Text style={s.heroHello}>{name ? tr('Hi {name} 👋', { name }) : tr('Hi there 👋')}</Text>
        <Text style={s.heroTitle}>{tr('Same groceries.\nLowest price.')}</Text>
        <View style={s.heroStores}>
          <View style={s.badgeStack}>
            {STORE_IDS.map((id, i) => (
              <View key={id} style={[s.stackItem, { marginLeft: i ? -6 : 0, zIndex: 4 - i }]}><StoreBadge id={id} size={22} /></View>
            ))}
          </View>
          <Text style={s.heroSub} numberOfLines={1}>{tr('Comparing 4 apps in {city}', { city: location.city.split(',')[0] })}</Text>
        </View>
      </LinearGradient>

      <View style={s.search}>
        <Search size={20} color={t.primary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={tr('Search milk, atta, chips…')}
          placeholderTextColor={t.textSubtle}
          style={s.searchInput}
          returnKeyType="search"
          autoCorrect={false}
          onFocus={onFocus}
          onBlur={onBlur}
          onSubmitEditing={onSubmit}
          accessibilityLabel={tr('Search products')}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel={tr('Clear search')} style={s.clearBtn}>
            <X size={14} color={t.textMuted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

// ─── Recent + popular searches (shown while the empty search box is focused) ──
function SearchSuggestions({ onPick }: { onPick: (q: string) => void }) {
  const s = useStyles();
  const t = useTheme();
  const recent = useUserStore((st) => st.recentSearches);
  return (
    <View style={s.suggest}>
      {recent.length > 0 && (
        <>
          <View style={s.suggestHead}>
            <Text style={s.suggestTitle}>{tr('Recent')}</Text>
            <Pressable onPress={() => useUserStore.getState().clearRecentSearches()} hitSlop={8}>
              <Text style={s.link}>{tr('Clear')}</Text>
            </Pressable>
          </View>
          {recent.map((r) => (
            <Pressable key={r} onPress={() => onPick(r)} style={s.recentRow} accessibilityRole="button">
              <Clock size={16} color={t.textSubtle} />
              <Text style={s.recentText}>{r}</Text>
            </Pressable>
          ))}
        </>
      )}
      <Text style={[s.suggestTitle, { marginTop: recent.length ? space.lg : 0, marginBottom: space.sm }]}>{tr('Popular')}</Text>
      <View style={[s.suggestRow, { justifyContent: 'flex-start' }]}>
        {POPULAR_SEARCHES.map((w) => <Chip key={w} label={w} active={false} onPress={() => onPick(w)} />)}
      </View>
    </View>
  );
}

// ─── Which app is cheapest across the catalogue ────────────────────────────
const Leaderboard = memo(function Leaderboard({ products }: { products: GroceryItem[] }) {
  const s = useStyles();
  const t = useTheme();
  const wins = useMemo(() => {
    const count: Record<StoreId, number> = { blinkit: 0, zepto: 0, swiggy: 0, bigbasket: 0 };
    for (const p of products) count[bestStoreFor(p).storeId]++;
    return STORE_IDS.map((id) => ({ id, n: count[id] })).sort((a, b) => b.n - a.n);
  }, [products]);
  const top = wins[0];
  const max = Math.max(top.n, 1);

  return (
    <View style={s.board}>
      <View style={s.boardHead}>
        <View style={s.boardIcon}><TrendingDown size={18} color={t.primary} /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.boardKicker}>{tr('CHEAPEST APP NEAR YOU')}</Text>
          <Text style={s.boardTitle}>
            {tr('{store} wins on {n} of {total} items', { store: STORES[top.id].name, n: top.n, total: products.length })}
          </Text>
        </View>
      </View>
      <View style={s.bars}>
        {wins.map(({ id, n }, i) => (
          <View key={id} style={s.barCol}>
            <Text style={[s.barValue, i === 0 && { color: t.primary }]}>{n}</Text>
            <View style={s.barTrack}>
              <View style={[s.barFill, { height: `${Math.max((n / max) * 100, 6)}%` }, i === 0 ? s.barFillTop : null]} />
            </View>
            <StoreBadge id={id} size={22} />
            <Text style={s.barLabel} numberOfLines={1}>{STORES[id].name}</Text>
          </View>
        ))}
      </View>
    </View>
  );
});

// ─── Carousel of the largest price differences ─────────────────────────────
const PriceGaps = memo(function PriceGaps({ products, onOpen }: { products: GroceryItem[]; onOpen: (id: string) => void }) {
  const s = useStyles();
  const t = useTheme();
  const top = useMemo(
    () => [...products].map((p) => ({ p, ...priceSpread(p), best: bestStoreFor(p) }))
      .filter((x) => x.saving > 0).sort((a, b) => b.saving - a.saving).slice(0, 8),
    [products]
  );
  if (!top.length) return null;
  return (
    <View>
      <View style={s.railHead}>
        <Sparkles size={18} color={t.accent} />
        <Text style={s.railTitle}>{tr('Biggest price gaps')}</Text>
      </View>
      <Text style={s.railSub}>{tr('Same product, very different prices across apps')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail} decelerationRate="fast" snapToInterval={156}>
        {top.map(({ p, saving, best }) => (
          <PressableScale key={p.id} onPress={() => onOpen(p.id)} style={s.gapCard}>
            <View>
              <ProductImage product={p} size={124} radius={14} />
              <View style={s.gapSave}><Text style={s.gapSaveText}>{tr('Save {amount}', { amount: rupees(saving) })}</Text></View>
            </View>
            <Text style={s.gapName} numberOfLines={2}>{p.name}</Text>
            <View style={s.gapBottom}>
              <StoreBadge id={best.storeId} size={18} />
              <Text style={s.gapPrice}>{p.stores[best.storeId].source === 'live' ? '' : '~'}{rupees(best.price)}</Text>
            </View>
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
});

function DataNote() {
  const s = useStyles();
  const t = useTheme();
  const offline = useCatalogStore((st) => st.offline);
  const lastUpdated = useCatalogStore((st) => st.lastUpdated);
  const products = useCatalogStore((st) => st.products);
  const liveStores = useMemo(() => {
    const set = new Set<StoreId>();
    for (const p of products) for (const id of STORE_IDS) if (p.stores[id].source === 'live') set.add(id);
    return [...set];
  }, [products]);

  const retry = () => useCatalogStore.getState().load(useUserStore.getState().location.code, { refreshing: true });
  const explain = () => Alert.alert(
    tr('About these prices'),
    (liveStores.length ? tr('Prices from {stores} are checked live for your area.', { stores: liveStores.map((id) => STORES[id].name).join(', ') }) + '\n\n' : '') +
    tr('Prices marked ~ are estimates. Those apps don’t let us check prices automatically, so the real price may differ a little. Always confirm the final price in the app before you pay.'),
  );

  if (offline) {
    return (
      <View style={[s.notice, s.noticeWarn]}>
        <WifiOff size={16} color={t.warning} />
        <Text style={[s.noticeText, { color: t.warning }]}>{tr('Can’t reach the price server. Showing estimates.')}</Text>
        <Pressable onPress={retry} hitSlop={8} style={s.retry} accessibilityRole="button" accessibilityLabel={tr('Retry')}>
          <RefreshCw size={14} color={t.warning} />
          <Text style={[s.retryText, { color: t.warning }]}>{tr('Retry')}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <Pressable onPress={explain} style={s.dataNoteRow} accessibilityRole="button" accessibilityLabel={tr('About these prices')}>
      <Info size={13} color={t.textSubtle} />
      <Text style={s.dataNote}>
        {liveStores.length ? tr('● Live from {stores}', { stores: liveStores.map((id) => STORES[id].name).join(', ') }) + ' · ' : ''}
        {tr('~ = estimated price')}{lastUpdated ? ' · ' + tr('updated {time}', { time: timeAgo(lastUpdated) }) : ''}
      </Text>
    </Pressable>
  );
}

/** Floating summary of the best way to buy the current cart. */
function CartBar() {
  const s = useStyles();
  const t = useTheme();
  const count = useCartCount();
  const setTab = useUi((st) => st.setTab);
  const { bestSingle, bestSplit, worstSingleTotal } = useCartComparison();
  if (count === 0 || !bestSingle) return null;
  const best = bestSplit ?? bestSingle;
  const saving = Math.max(worstSingleTotal - best.total, 0);
  return (
    <PressableScale style={s.cartBar} onPress={() => setTab('cart')} accessibilityRole="button" accessibilityLabel={tr('Open cart')}>
      <View style={s.badgeStack}>
        {best.stores.map((sp, i) => (
          <View key={sp.storeId} style={[s.stackItem, { marginLeft: i ? -8 : 0, zIndex: 4 - i }]}><StoreBadge id={sp.storeId} size={30} /></View>
        ))}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.cartBarTitle}>
          {trn(count, '{count} item', '{count} items')} · {rupees(best.total)}<Text style={s.cartBarFees}> {tr('incl. delivery')}</Text>
        </Text>
        <Text style={s.cartBarSub} numberOfLines={1}>
          {saving > 0 ? tr('You save {amount}', { amount: rupees(saving) }) : tr('Best price found')}
          {' · '}{bestSplit ? tr('split across {n} apps', { n: bestSplit.stores.length }) : tr('on {store}', { store: STORES[bestSingle.singleStore!].name })}
        </Text>
      </View>
      <View style={s.cartBarGo}><ArrowRight size={18} color={t.onPrimary} /></View>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  list: { paddingBottom: 120 },

  heroWrap: { marginBottom: space.lg },
  hero: { paddingHorizontal: space.lg, paddingBottom: 52, overflow: 'hidden', borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.07)' },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 34, height: 34, borderRadius: 10 },
  brand: { fontSize: 19, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.3 },
  locPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, height: 34,
    borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
  },
  locText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  heroHello: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.85)', marginTop: space.xl },
  heroTitle: { ...font.display, color: '#FFFFFF', marginTop: 4 },
  heroStores: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space.md },
  heroSub: { fontSize: 13, fontWeight: '500', color: 'rgba(255,255,255,0.85)', flexShrink: 1 },
  badgeStack: { flexDirection: 'row' },
  stackItem: { borderRadius: 10, borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)' },

  search: {
    flexDirection: 'row', alignItems: 'center', gap: 10, height: 54, marginTop: -27,
    marginHorizontal: space.lg, paddingHorizontal: space.lg, borderRadius: radius.md,
    backgroundColor: t.surface, borderWidth: t.dark ? 1 : 0, borderColor: t.border, ...elevation(t, 3),
  },
  searchInput: { flex: 1, fontSize: 15, fontWeight: '500', color: t.text, paddingVertical: 0 },
  clearBtn: { width: 22, height: 22, borderRadius: 11, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center' },

  cats: { gap: 14, paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.sm },
  cat: { alignItems: 'center', width: 70, gap: 6 },
  catTile: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  catTileActive: { borderColor: t.primary },
  catEmoji: { fontSize: 30 },
  catLabel: { fontSize: 11, fontWeight: '600', color: t.textMuted, textAlign: 'center' },
  catLabelActive: { color: t.text, fontWeight: '800' },

  board: {
    marginHorizontal: space.lg, marginTop: space.lg, padding: space.lg, borderRadius: radius.lg,
    backgroundColor: t.surface, borderWidth: t.dark ? 1 : 0, borderColor: t.border, ...elevation(t, 1),
  },
  boardHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  boardIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' },
  boardKicker: { fontSize: 10, fontWeight: '800', color: t.primary, letterSpacing: 0.8 },
  boardTitle: { fontSize: 16, fontWeight: '700', color: t.text, marginTop: 2 },
  bars: { flexDirection: 'row', gap: space.md, marginTop: space.lg },
  barCol: { flex: 1, alignItems: 'center', gap: 6 },
  barValue: { fontSize: 13, fontWeight: '800', color: t.textMuted },
  barTrack: { width: '100%', height: 44, borderRadius: 8, backgroundColor: t.surfaceAlt, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 8, backgroundColor: t.textSubtle, opacity: 0.35 },
  barFillTop: { backgroundColor: t.primary, opacity: 1 },
  barLabel: { fontSize: 11, fontWeight: '600', color: t.textMuted },

  railHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: space.lg, marginTop: space.xl },
  railTitle: { ...font.h2, color: t.text },
  railSub: { fontSize: 13, fontWeight: '500', color: t.textMuted, paddingHorizontal: space.lg, marginTop: 2 },
  rail: { gap: 12, paddingHorizontal: space.lg, paddingVertical: space.md },
  gapCard: {
    width: 144, padding: 10, borderRadius: radius.lg, backgroundColor: t.surface,
    borderWidth: t.dark ? 1 : 0, borderColor: t.border, ...elevation(t, 1),
  },
  image: { width: '100%', height: '100%' },
  gapSave: { position: 'absolute', left: 6, top: 6, backgroundColor: t.accent, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  gapSaveText: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },
  gapName: { fontSize: 13, fontWeight: '700', color: t.text, marginTop: 8, height: 34, lineHeight: 17 },
  gapBottom: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  gapPrice: { fontSize: 16, fontWeight: '800', color: t.primary },

  listHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: space.lg, marginTop: space.xl },
  listTitle: { ...font.h2, color: t.text, flexShrink: 1 },
  listCount: { fontSize: 13, fontWeight: '600', color: t.textSubtle },
  sortRow: { flexDirection: 'row', gap: 8, paddingHorizontal: space.lg, marginTop: space.md },
  sortPill: { paddingHorizontal: 12, height: 32, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: t.surfaceAlt },
  sortPillActive: { backgroundColor: t.ink },
  sort: { fontSize: 12, color: t.textMuted, fontWeight: '600' },
  sortActive: { color: t.onInk, fontWeight: '700' },
  dataNoteRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.lg, marginTop: space.md, marginBottom: space.md },
  dataNote: { fontSize: 11, fontWeight: '500', color: t.textSubtle, flexShrink: 1 },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: t.warning },
  retryText: { fontSize: 12, fontWeight: '800' },
  link: { fontSize: 13, fontWeight: '700', color: t.primary },
  suggest: { marginHorizontal: space.lg, marginBottom: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: t.surface, borderWidth: t.dark ? 1 : 0, borderColor: t.border, ...elevation(t, 1) },
  suggestHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  suggestTitle: { fontSize: 12, fontWeight: '800', color: t.textMuted, letterSpacing: 0.6, textTransform: 'uppercase' },
  suggestRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  recentText: { fontSize: 15, fontWeight: '600', color: t.text },
  notice: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.lg, marginVertical: space.md, padding: space.md, borderRadius: radius.md },
  noticeWarn: { backgroundColor: t.warningSoft },
  noticeText: { fontSize: 13, fontWeight: '600', flex: 1 },

  skeleton: { height: 176, marginHorizontal: space.lg, marginBottom: 12, borderRadius: radius.lg, backgroundColor: t.surfaceAlt },

  cartBar: {
    position: 'absolute', left: space.lg, right: space.lg, bottom: space.md,
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    backgroundColor: t.ink, borderRadius: radius.lg, paddingVertical: 12, paddingLeft: 14, paddingRight: 12,
    ...elevation(t, 3), shadowOpacity: 0.25,
  },
  cartBarTitle: { fontSize: 16, fontWeight: '800', color: t.onInk },
  cartBarFees: { fontSize: 12, fontWeight: '600', color: t.onInk, opacity: 0.7 },
  cartBarSub: { fontSize: 12, fontWeight: '700', color: t.dark ? '#0B7A4B' : '#6EE7B0', marginTop: 1 },
  cartBarGo: { width: 40, height: 40, borderRadius: 12, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' },
}));
