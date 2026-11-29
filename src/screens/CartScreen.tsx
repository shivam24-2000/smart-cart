import { LinearGradient } from 'expo-linear-gradient';
import { AlertTriangle, ArrowRight, Check, Clock, ShoppingBasket, Trash2, Truck } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, EmptyState, PressableScale, QtyControl, SectionTitle, StoreBadge } from '../components/ui';
import { ProductImage } from '../components/ProductImage';
import { formatEta, rupees } from '../lib/format';
import type { CartPlan, StorePlan } from '../lib/optimizer';
import { STORES } from '../mockData';
import { useCartCount } from '../store/cart';
import { addToCart, clearCart, removeFromCart } from '../store/cartActions';
import { useChosenPlan } from '../store/hooks';
import { useUi } from '../store/ui';
import { elevation, font, makeStyles, radius, space, useTheme } from '../theme';
import { tr, trn } from '../i18n';

export function CartScreen() {
  const s = useStyles();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const count = useCartCount();
  const { entries, singles, bestSingle, bestSplit, worstSingleTotal, plan } = useChosenPlan();
  const setPlanChoice = useUi((st) => st.setPlanChoice);
  const setTab = useUi((st) => st.setTab);

  if (entries.length === 0 || !plan || !bestSingle) {
    return (
      <View style={[s.screen, { paddingTop: insets.top + space.sm }]}>
        <Text style={[s.title, s.pad]}>{tr('Your cart')}</Text>
        <EmptyState
          icon={<ShoppingBasket size={38} color={t.primary} />}
          title={tr('Your cart is empty')}
          body={tr('Add groceries and we’ll work out which app, or mix of apps, is cheapest after delivery fees.')}
          action={<Button label={tr('Start shopping')} onPress={() => setTab('shop')} style={{ marginTop: space.lg, alignSelf: 'stretch' }}
            iconRight={<ArrowRight size={18} color={t.onPrimary} />} />}
        />
      </View>
    );
  }

  const saving = Math.max(worstSingleTotal - plan.total, 0);
  const isSplit = plan.stores.length > 1;
  const maxTotal = Math.max(...singles.map((p) => p.total));
  const minTotal = Math.min(...singles.map((p) => p.total));

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={[s.content, { paddingTop: insets.top + space.sm }]} showsVerticalScrollIndicator={false}>
        <View style={s.titleRow}>
          <View>
            <Text style={s.title}>{tr('Your cart')}</Text>
            <Text style={s.subtitle}>{trn(count, '{count} item', '{count} items')} · {tr('compared across 4 apps')}</Text>
          </View>
          <Pressable onPress={clearCart} hitSlop={10} style={s.clearBtn} accessibilityLabel={tr('Clear cart')}>
            <Trash2 size={16} color={t.textMuted} />
          </Pressable>
        </View>

        {/* ─── Best pick ─── */}
        <LinearGradient colors={[t.heroFrom, t.heroTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.pick}>
          <View style={[s.blob, { width: 160, height: 160, right: -50, top: -60 }]} />
          <Text style={s.pickKicker}>{plan === (bestSplit ?? bestSingle) ? tr('SMARTCART PICK') : tr('YOUR CHOICE')}</Text>
          <View style={s.pickRow}>
            <Text style={s.pickTotal}>{rupees(plan.total)}</Text>
            <View style={s.badgeStack}>
              {plan.stores.map((sp, i) => (
                <View key={sp.storeId} style={[s.stackItem, { marginLeft: i ? -8 : 0, zIndex: 5 - i }]}>
                  <StoreBadge id={sp.storeId} size={34} />
                </View>
              ))}
            </View>
          </View>
          <Text style={s.pickWhere}>
            {isSplit
              ? tr('Split across {stores}', { stores: plan.stores.map((x) => STORES[x.storeId].name).join(' + ') })
              : tr('Everything from {store}', { store: STORES[plan.stores[0].storeId].name })}
          </Text>
          <View style={s.pickChips}>
            {saving > 0 && <View style={s.pickChip}><Text style={s.pickChipText}>{tr('You save {amount}', { amount: rupees(saving) })}</Text></View>}
            <View style={s.pickChipGhost}>
              <Clock size={12} color="#FFFFFF" />
              <Text style={s.pickChipGhostText}>{plan.stores.map((x) => formatEta(x.deliveryTime)).join(' / ')}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* ─── One app vs split ─── */}
        {bestSplit && (
          <View style={s.toggleRow}>
            <ToggleCard
              selected={plan === bestSingle}
              onPress={() => setPlanChoice({ kind: 'single', storeId: bestSingle.singleStore! })}
              label={tr('One app')}
              value={rupees(bestSingle.total)}
              sub={tr('{store} · 1 delivery', { store: STORES[bestSingle.singleStore!].name })}
            />
            <ToggleCard
              selected={plan === bestSplit}
              onPress={() => setPlanChoice({ kind: 'split' })}
              label={tr('Split ({n} apps)', { n: bestSplit.stores.length })}
              value={rupees(bestSplit.total)}
              sub={tr('{amount} cheaper', { amount: rupees(bestSingle.total - bestSplit.total) })}
              highlight
            />
          </View>
        )}

        {/* ─── Every app ─── */}
        <SectionTitle title={tr('Every app, side by side')} subtitle={tr('Total including delivery & platform fees')} />
        <View style={s.card}>
          {singles.map((p) => (
            <AppBar key={p.singleStore} plan={p} selected={plan === p} min={minTotal} max={maxTotal}
              onPress={() => setPlanChoice({ kind: 'single', storeId: p.singleStore! })} />
          ))}
        </View>

        {/* ─── Breakdown ─── */}
        <SectionTitle title={isSplit ? tr('Your {n} orders', { n: plan.stores.length }) : tr('Your order')} />
        <View style={{ gap: space.md }}>
          {plan.stores.map((sp) => <StoreOrder key={sp.storeId} plan={sp} />)}
        </View>
        {plan.unavailable.length > 0 && (
          <View style={[s.notice, { marginTop: space.md }]}>
            <AlertTriangle size={16} color={t.warning} />
            <Text style={s.noticeText}>{tr('Not in stock: {items}', { items: plan.unavailable.map((p) => p.name).join(', ') })}</Text>
          </View>
        )}
        {plan.hasEstimates && (
          <Text style={s.footnote}>{tr('Prices marked ~ are estimates. Each app sets the final price at checkout.')}</Text>
        )}
      </ScrollView>

      <View style={s.footer}>
        <View>
          <Text style={s.footerLabel}>{tr('To pay')}</Text>
          <Text style={s.footerTotal}>{rupees(plan.total)}</Text>
        </View>
        <Button
          label={isSplit ? tr('Place {n} orders', { n: plan.stores.length }) : tr('Order on {store}', { store: STORES[plan.stores[0].storeId].name })}
          onPress={() => useUi.getState().setCheckoutOpen(true)}
          iconRight={<ArrowRight size={18} color={t.onPrimary} />}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

function ToggleCard({ selected, onPress, label, value, sub, highlight }: {
  selected: boolean; onPress: () => void; label: string; value: string; sub: string; highlight?: boolean;
}) {
  const s = useStyles();
  return (
    <PressableScale onPress={onPress} style={[s.toggle, selected && s.toggleOn]} accessibilityState={{ selected }} accessibilityLabel={label}>
      <Text style={s.toggleLabel}>{label}</Text>
      <Text style={s.toggleValue}>{value}</Text>
      <Text style={[s.toggleSub, highlight && s.toggleSubHi]} numberOfLines={1}>{sub}</Text>
    </PressableScale>
  );
}

function AppBar({ plan, selected, min, max, onPress }: { plan: CartPlan; selected: boolean; min: number; max: number; onPress: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const id = plan.singleStore!;
  const isMin = plan.total === min && plan.unavailable.length === 0;
  // Bars start at 55% so small differences are still visible
  const pct = max === min ? 100 : 55 + 45 * ((plan.total - min) / (max - min));
  return (
    <Pressable onPress={onPress} style={[s.appRow, selected && s.appRowOn]} accessibilityState={{ selected }}>
      <StoreBadge id={id} size={30} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={s.appTop}>
          <Text style={s.appName}>{STORES[id].name}</Text>
          {isMin && <Text style={s.cheapest}>{tr('CHEAPEST')}</Text>}
          {plan.unavailable.length > 0 && <Text style={s.unavail}>{tr('{n} unavailable', { n: plan.unavailable.length })}</Text>}
          <Text style={[s.appTotal, isMin && { color: t.primary }]}>{rupees(plan.total)}</Text>
        </View>
        <View style={s.track}>
          <View style={[s.fill, { width: `${pct}%` }, isMin ? s.fillBest : null]} />
        </View>
      </View>
      <View style={[s.radio, selected && s.radioOn]}>{selected && <Check size={12} color={t.onPrimary} strokeWidth={3} />}</View>
    </Pressable>
  );
}

function StoreOrder({ plan }: { plan: StorePlan }) {
  const s = useStyles();
  const t = useTheme();
  const cfg = STORES[plan.storeId];
  const progress = Math.min(plan.subtotal / cfg.freeDeliveryThreshold, 1);
  return (
    <View style={s.card}>
      <View style={s.orderHead}>
        <StoreBadge id={plan.storeId} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={s.orderStore}>{cfg.name}</Text>
          <Text style={s.orderMeta}>{trn(plan.lines.length, '{count} item', '{count} items')} · {tr('arrives in {eta}', { eta: formatEta(plan.deliveryTime) })}</Text>
        </View>
        <Text style={s.orderTotal}>{rupees(plan.total)}</Text>
      </View>

      {plan.lines.map((l) => (
        <View key={l.product.id} style={s.line}>
          <ProductImage product={l.product} size={48} radius={12} />
          <Pressable style={{ flex: 1 }} onPress={() => useUi.getState().openProduct(l.product.id)}
            accessibilityRole="button" accessibilityHint={tr('Shows this item’s price in every app')}>
            <Text style={s.lineName} numberOfLines={1}>{l.product.name}</Text>
            <Text style={s.lineMeta}>{l.product.quantity} · {rupees(l.total)} · <Text style={s.compareLink}>{tr('compare')}</Text></Text>
          </Pressable>
          <QtyControl qty={l.quantity} onAdd={() => addToCart(l.product.id)} onRemove={() => removeFromCart(l.product.id)} />
        </View>
      ))}

      <View style={s.freeBox}>
        <View style={s.freeTop}>
          <Truck size={14} color={plan.deliveryFee === 0 ? t.primary : t.textMuted} />
          <Text style={[s.freeText, plan.deliveryFee === 0 && { color: t.primary }]}>
            {plan.deliveryFee === 0 ? tr('Free delivery unlocked') : tr('Add {amount} more for free delivery', { amount: rupees(plan.toFreeDelivery) })}
          </Text>
        </View>
        <View style={s.freeTrack}><View style={[s.freeFill, { width: `${progress * 100}%` }]} /></View>
      </View>

      <View style={s.fees}>
        <FeeRow label={tr('Items')} value={rupees(plan.subtotal)} />
        <FeeRow label={tr('Delivery')} value={plan.deliveryFee === 0 ? tr('FREE') : rupees(plan.deliveryFee)} good={plan.deliveryFee === 0} />
        <FeeRow label={tr('Platform fee')} value={rupees(plan.platformFee)} />
      </View>
    </View>
  );
}

function FeeRow({ label, value, good }: { label: string; value: string; good?: boolean }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.feeRow}>
      <Text style={s.feeLabel}>{label}</Text>
      <Text style={[s.feeValue, good && { color: t.primary }]}>{value}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  pad: { paddingHorizontal: space.lg },
  content: { padding: space.lg, paddingBottom: 130 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.lg },
  title: { ...font.title, color: t.text },
  subtitle: { fontSize: 13, fontWeight: '500', color: t.textMuted, marginTop: 2 },
  clearBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center', ...elevation(t, 1) },

  pick: { borderRadius: radius.lg, padding: space.xl, overflow: 'hidden' },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)' },
  pickKicker: { fontSize: 11, fontWeight: '800', color: 'rgba(255,255,255,0.8)', letterSpacing: 1 },
  pickRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  pickTotal: { fontSize: 40, fontWeight: '800', color: '#FFFFFF', letterSpacing: -1 },
  badgeStack: { flexDirection: 'row' },
  stackItem: { borderRadius: 12, borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)' },
  pickWhere: { fontSize: 15, fontWeight: '600', color: 'rgba(255,255,255,0.92)', marginTop: 2 },
  pickChips: { flexDirection: 'row', gap: 8, marginTop: space.lg, flexWrap: 'wrap' },
  pickChip: { backgroundColor: '#FFFFFF', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  pickChipText: { fontSize: 13, fontWeight: '800', color: '#0A7A4B' },
  pickChipGhost: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  pickChipGhostText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

  toggleRow: { flexDirection: 'row', gap: space.md, marginTop: space.md },
  toggle: {
    flex: 1, padding: space.md, borderRadius: radius.md, backgroundColor: t.surface,
    borderWidth: 2, borderColor: 'transparent', ...elevation(t, 1),
  },
  toggleOn: { borderColor: t.primary },
  toggleLabel: { fontSize: 12, fontWeight: '700', color: t.textMuted },
  toggleValue: { fontSize: 20, fontWeight: '800', color: t.text, marginTop: 2 },
  toggleSub: { fontSize: 12, fontWeight: '500', color: t.textMuted, marginTop: 2 },
  toggleSubHi: { color: t.primary, fontWeight: '700' },

  card: { backgroundColor: t.surface, borderRadius: radius.lg, padding: space.lg, gap: space.md, borderWidth: t.dark ? 1 : 0, borderColor: t.border, ...elevation(t, 1) },

  appRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: 8, marginHorizontal: -8, borderRadius: radius.md },
  appRowOn: { backgroundColor: t.primarySoft },
  appTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  appName: { fontSize: 14, fontWeight: '700', color: t.text },
  cheapest: { fontSize: 9, fontWeight: '800', color: t.onPrimary, backgroundColor: t.primary, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, overflow: 'hidden', letterSpacing: 0.4 },
  unavail: { fontSize: 11, fontWeight: '600', color: t.warning },
  appTotal: { fontSize: 15, fontWeight: '800', color: t.text, marginLeft: 'auto' },
  track: { height: 8, borderRadius: 4, backgroundColor: t.surfaceAlt, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: t.textSubtle, opacity: 0.45 },
  fillBest: { backgroundColor: t.primary, opacity: 1 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: t.border, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: t.primary, borderColor: t.primary },

  orderHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.md, borderBottomWidth: 1, borderBottomColor: t.border },
  orderStore: { fontSize: 16, fontWeight: '800', color: t.text },
  orderMeta: { fontSize: 12, fontWeight: '500', color: t.textMuted, marginTop: 1 },
  orderTotal: { fontSize: 18, fontWeight: '800', color: t.text },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  lineName: { fontSize: 14, fontWeight: '700', color: t.text },
  lineMeta: { fontSize: 12, fontWeight: '500', color: t.textMuted, marginTop: 1 },
  compareLink: { color: t.primary, fontWeight: '700' },

  freeBox: { backgroundColor: t.surfaceAlt, borderRadius: radius.md, padding: space.md, gap: 8 },
  freeTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  freeText: { fontSize: 12, fontWeight: '700', color: t.textMuted },
  freeTrack: { height: 6, borderRadius: 3, backgroundColor: t.border, overflow: 'hidden' },
  freeFill: { height: '100%', borderRadius: 3, backgroundColor: t.primary },
  fees: { gap: 6 },
  feeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  feeLabel: { fontSize: 13, fontWeight: '500', color: t.textMuted },
  feeValue: { fontSize: 13, fontWeight: '700', color: t.text },

  notice: { flexDirection: 'row', gap: space.sm, alignItems: 'center', backgroundColor: t.warningSoft, padding: space.md, borderRadius: radius.md },
  noticeText: { fontSize: 13, fontWeight: '600', color: t.warning, flex: 1 },
  footnote: { fontSize: 11, fontWeight: '500', color: t.textSubtle, marginTop: space.md, lineHeight: 16 },

  footer: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: space.lg,
    paddingHorizontal: space.lg, paddingVertical: space.md, backgroundColor: t.surface,
    borderTopWidth: t.dark ? 1 : 0, borderTopColor: t.border, ...elevation(t, 2), shadowOffset: { width: 0, height: -2 },
  },
  footerLabel: { fontSize: 12, fontWeight: '600', color: t.textMuted },
  footerTotal: { fontSize: 22, fontWeight: '800', color: t.text, letterSpacing: -0.4 },
}));
