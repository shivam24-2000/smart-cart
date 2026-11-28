import { LinearGradient } from 'expo-linear-gradient';
import { Bell, BellOff, ExternalLink, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { toast } from '../components/Toast';
import { Button, Chip, QtyControl, SourceBadge, StoreBadge, StoreLabel } from '../components/ui';
import { ProductImage } from '../components/ProductImage';
import { rupees, timeAgo } from '../lib/format';
import { openInStore } from '../lib/handoff';
import { bestStoreFor, priceSpread } from '../lib/optimizer';
import { STORE_IDS, STORES } from '../mockData';
import { useCartQty } from '../store/cart';
import { addToCart, removeFromCart } from '../store/cartActions';
import { useCatalogStore } from '../store/catalog';
import { useUi } from '../store/ui';
import { useUserStore } from '../store/user';
import { elevation, font, makeStyles, radius, space, useTheme } from '../theme';

export function ProductSheet() {
  const productId = useUi((s) => s.productId);
  const close = () => useUi.getState().openProduct(null);
  return (
    <Modal visible={!!productId} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      {productId ? <ProductDetail id={productId} onClose={close} /> : null}
    </Modal>
  );
}

function ProductDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const product = useCatalogStore((st) => st.byId[id]);
  const qty = useCartQty(id);
  const alert = useUserStore((st) => st.alerts.find((a) => a.productId === id && a.isActive));

  const [customAlert, setCustomAlert] = useState('');
  const rows = useMemo(() => {
    if (!product) return [];
    return STORE_IDS.map((sid) => ({ sid, ...product.stores[sid] }))
      .sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.price - b.price);
  }, [product]);

  if (!product) {
    return (
      <SafeAreaView style={s.screen}>
        <Pressable onPress={onClose} style={s.close} hitSlop={10}><X size={22} color={t.text} /></Pressable>
        <Text style={[s.name, { padding: space.xl }]}>This product isn’t available here.</Text>
      </SafeAreaView>
    );
  }

  const best = bestStoreFor(product);
  const { saving, max } = priceSpread(product);
  const alertTargets = [0.95, 0.9, 0.8].map((f) => Math.floor(best.price * f)).filter((v, i, a) => v > 0 && a.indexOf(v) === i);

  const submitCustom = () => {
    const v = parseInt(customAlert, 10);
    if (!v || v <= 0) return toast('Enter a price in rupees');
    if (v >= best.price) return toast(`It’s already ${rupees(best.price)}. Pick a lower price`);
    setAlert(v);
    setCustomAlert('');
  };

  const setAlert = (target: number) => {
    useUserStore.getState().upsertAlert({ productId: id, productName: product.name, targetPrice: target });
    toast(`We’ll tell you when it’s ${rupees(target)} or less`);
  };

  return (
    <SafeAreaView style={s.screen} edges={['bottom']}>
      <View style={s.header}>
        <Text style={s.headerTitle}>Price comparison</Text>
        <Pressable onPress={onClose} style={s.close} hitSlop={10} accessibilityLabel="Close">
          <X size={22} color={t.text} />
        </Pressable>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <View style={s.hero}>
          <ProductImage product={product} size="100%" radius={24} />
          {saving > 0 && <View style={s.heroSave}><Text style={s.heroSaveText}>Save up to {rupees(saving)}</Text></View>}
        </View>
        <View style={{ gap: 4 }}>
          <Text style={s.brand}>{product.brand.toUpperCase()} · {product.quantity}</Text>
          <Text style={s.name}>{product.name}</Text>
        </View>

        <LinearGradient colors={[t.heroFrom, t.heroTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.summary}>
          <View style={{ flex: 1 }}>
            <Text style={s.summaryLabel}>CHEAPEST RIGHT NOW</Text>
            <Text style={s.summaryPrice}>{product.stores[best.storeId].source === 'live' ? '' : '~'}{rupees(best.price)}</Text>
            <Text style={s.summarySave}>
              on {STORES[best.storeId].name}{saving > 0 ? ` · ${rupees(max)} at the priciest app` : ''}
            </Text>
          </View>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <View style={s.summaryBadge}><StoreBadge id={best.storeId} size={44} /></View>
            <Pressable onPress={() => openInStore(best.storeId, product)} style={s.openBest} hitSlop={6}
              accessibilityRole="link" accessibilityLabel={`Open in ${STORES[best.storeId].name}`}>
              <Text style={s.openBestText}>Open</Text>
              <ExternalLink size={12} color={t.heroFrom} />
            </Pressable>
          </View>
        </LinearGradient>

        <Text style={s.sectionTitle}>All prices</Text>
        <View style={s.table}>
          {rows.map((r, i) => (
            <View key={r.sid} style={[s.storeRow, i > 0 && s.divider]}>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={s.inline}>
                  <StoreLabel id={r.sid} size="body" muted={!r.inStock} />
                  <SourceBadge source={r.source} />
                </View>
                <Text style={s.storeMeta}>
                  {r.inStock ? r.deliveryTime : 'Out of stock'}
                  {r.source === 'live' && r.updatedAt ? ` · checked ${timeAgo(r.updatedAt)}` : ''}
                </Text>
              </View>
              <View style={s.priceCol}>
                <Text style={[s.price, r.sid === best.storeId && r.inStock && s.priceBest, !r.inStock && s.priceOut]}>
                  {r.source === 'live' ? '' : '~'}{rupees(r.price)}
                </Text>
                {r.originalPrice > r.price && <Text style={s.mrp}>{rupees(r.originalPrice)}</Text>}
              </View>
              <Pressable
                onPress={() => openInStore(r.sid, product)}
                style={s.open}
                hitSlop={8}
                accessibilityLabel={`Open in ${STORES[r.sid].name}`}
              >
                <ExternalLink size={18} color={t.textMuted} />
              </Pressable>
            </View>
          ))}
        </View>
        <Text style={s.footnote}>
          LIVE prices are read from the store for your area. EST. prices are modelled and may differ, so check in the app before you pay.
        </Text>

        <View style={s.alertBox}>
          {alert ? (
            <View style={s.inline}>
              <Bell size={18} color={t.primary} />
              <Text style={[s.alertText, { flex: 1 }]}>Alert set for {rupees(alert.targetPrice)} or less</Text>
              <Button compact variant="secondary" label="Remove" icon={<BellOff size={14} color={t.text} />}
                onPress={() => useUserStore.getState().deleteAlert(id)} />
            </View>
          ) : (
            <>
              <Text style={s.alertText}>Tell me when it drops to</Text>
              <View style={s.alertChips}>
                {alertTargets.map((v) => <Chip key={v} label={rupees(v)} active={false} onPress={() => setAlert(v)} />)}
              </View>
              <View style={s.customRow}>
                <Text style={s.rupee}>₹</Text>
                <TextInput
                  value={customAlert}
                  onChangeText={(v) => setCustomAlert(v.replace(/\D/g, ''))}
                  placeholder="Or enter your own price"
                  placeholderTextColor={t.textSubtle}
                  keyboardType="number-pad"
                  maxLength={5}
                  style={s.customInput}
                  onSubmitEditing={submitCustom}
                  returnKeyType="done"
                  accessibilityLabel="Custom alert price"
                />
                {customAlert ? <Button compact label="Set" onPress={submitCustom} /> : null}
              </View>
            </>
          )}
        </View>
      </ScrollView>
      </KeyboardAvoidingView>

      <View style={s.footer}>
        <View style={{ flex: 1 }}>
          <Text style={s.footerLabel}>{qty > 0 ? 'In your cart' : 'Add to compare in cart'}</Text>
          {qty > 0 && <Text style={s.footerValue}>{rupees(best.price * qty)} at best price</Text>}
        </View>
        <QtyControl size="large" qty={qty}
          onAdd={() => addToCart(id, { quiet: true })}
          onRemove={() => removeFromCart(id)} />
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingVertical: space.md },
  headerTitle: { ...font.h3, color: t.text },
  close: { padding: 4 },
  content: { padding: space.lg, paddingTop: 0, gap: space.lg },
  hero: { width: '100%', maxWidth: 320, aspectRatio: 1, alignSelf: 'center' },
  heroSave: { position: 'absolute', top: 12, left: 12, backgroundColor: t.accent, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  heroSaveText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  brand: { fontSize: 12, color: t.textMuted, fontWeight: '700', letterSpacing: 0.6 },
  name: { fontSize: 22, fontWeight: '800', color: t.text, letterSpacing: -0.4 },
  qty: { ...font.small, color: t.textMuted },

  summary: { borderRadius: radius.lg, padding: space.lg, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  summaryLabel: { fontSize: 11, color: 'rgba(255,255,255,0.8)', fontWeight: '800', letterSpacing: 1 },
  summaryPrice: { fontSize: 34, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.8 },
  summarySave: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.9)' },
  summaryBadge: { borderRadius: 16, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
  sectionTitle: { ...font.h2, color: t.text, marginBottom: -space.sm },

  table: { backgroundColor: t.surface, borderRadius: radius.lg, paddingHorizontal: space.lg, borderWidth: t.dark ? 1 : 0, borderColor: t.border, ...elevation(t, 1) },
  storeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: t.border },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  storeMeta: { ...font.small, color: t.textMuted },
  priceCol: { alignItems: 'flex-end' },
  price: { ...font.h3, color: t.text },
  priceBest: { color: t.primary, fontWeight: '800' },
  priceOut: { color: t.textSubtle },
  mrp: { ...font.tiny, color: t.textSubtle, textDecorationLine: 'line-through' },
  open: { padding: 4 },
  footnote: { ...font.tiny, color: t.textSubtle, lineHeight: 16, marginTop: -space.sm },

  alertBox: { backgroundColor: t.surface, borderRadius: radius.lg, padding: space.lg, gap: space.md, borderWidth: t.dark ? 1 : 0, borderColor: t.border, ...elevation(t, 1) },
  alertText: { ...font.body, color: t.text, fontWeight: '500' },
  alertChips: { flexDirection: 'row', gap: space.sm },
  customRow: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: radius.md, backgroundColor: t.surfaceAlt, paddingLeft: space.md, paddingRight: 4 },
  rupee: { fontSize: 15, fontWeight: '700', color: t.textMuted },
  customInput: { flex: 1, fontSize: 15, fontWeight: '600', color: t.text, paddingVertical: 0 },
  openBest: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFFFF', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  openBestText: { fontSize: 12, fontWeight: '800', color: t.heroFrom },

  footer: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg,
    borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.surface,
  },
  footerLabel: { ...font.small, color: t.textMuted },
  footerValue: { ...font.h3, color: t.text },
}));
