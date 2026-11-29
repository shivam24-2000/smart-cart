import { Check, CircleCheck, ExternalLink, Info, Lock, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { toast } from '../components/Toast';
import { Button, StoreLabel } from '../components/ui';
import { rupees } from '../lib/format';
import { openInStore } from '../lib/handoff';
import type { CartPlan, StorePlan } from '../lib/optimizer';
import { STORES } from '../mockData';
import { useCartStore } from '../store/cart';
import { useChosenPlan } from '../store/hooks';
import { useUi } from '../store/ui';
import { useUserStore } from '../store/user';
import { font, makeStyles, radius, space, useTheme } from '../theme';
import type { Order, StoreId } from '../types';
import { tr } from '../i18n';

export function CheckoutSheet() {
  const open = useUi((s) => s.checkoutOpen);
  const close = () => useUi.getState().setCheckoutOpen(false);
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      {open ? <Checkout onClose={close} /> : null}
    </Modal>
  );
}

function Checkout({ onClose }: { onClose: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const { plan: livePlan, worstSingleTotal } = useChosenPlan();
  // Snapshot the plan: placing one order removes its items from the cart, which
  // must not reshuffle the remaining orders while the user is mid-way through.
  const [snapshot] = useState(() => ({ plan: livePlan, worst: worstSingleTotal }));
  const plan = snapshot.plan as CartPlan | null;
  const signedIn = useUserStore((st) => !!st.session);
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [placed, setPlaced] = useState<Partial<Record<StoreId, boolean>>>({});

  if (!plan || plan.stores.length === 0) {
    return (
      <SafeAreaView style={s.screen}>
        <Header onClose={onClose} title={tr('Checkout')} />
        <Text style={[s.body, { padding: space.lg }]}>{tr('Your cart is empty.')}</Text>
      </SafeAreaView>
    );
  }

  const totalSaving = Math.max(snapshot.worst - plan.total, 0);
  const allPlaced = plan.stores.every((sp) => placed[sp.storeId]);
  const placedCount = plan.stores.filter((sp) => placed[sp.storeId]).length;

  const openItem = async (sp: StorePlan, productId: string) => {
    const line = sp.lines.find((l) => l.product.id === productId)!;
    const ok = await openInStore(sp.storeId, line.product);
    if (ok) setOpened((o) => ({ ...o, [`${sp.storeId}:${productId}`]: true }));
    else toast(tr('Couldn’t open {store}', { store: STORES[sp.storeId].name }));
  };

  const markPlaced = (sp: StorePlan) => {
    const order: Order = {
      id: `ORD-${Date.now().toString(36).toUpperCase()}-${sp.storeId.slice(0, 2).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      storeId: sp.storeId,
      total: sp.total,
      saved: plan.total > 0 ? Math.round(totalSaving * (sp.total / plan.total)) : 0,
      items: sp.lines.map((l) => ({ productId: l.product.id, name: l.product.name, quantity: l.quantity, price: l.total })),
    };
    useUserStore.getState().addOrders([order]); // no-op for guests: history is only kept for signed-in users
    useCartStore.getState().removeAll(sp.lines.map((l) => l.product.id));
    setPlaced((p) => ({ ...p, [sp.storeId]: true }));
  };

  const finish = () => {
    if (allPlaced && totalSaving > 0) toast(tr('Nice, you saved about {amount} on this shop', { amount: rupees(totalSaving) }));
    else if (!allPlaced && placedCount > 0) toast(tr('The rest of your items are still in your cart'));
    useUi.getState().setPlanChoice(null);
    onClose();
  };

  return (
    <SafeAreaView style={s.screen} edges={['bottom']}>
      <Header onClose={onClose} title={plan.stores.length > 1 ? tr('Place {n} orders', { n: plan.stores.length }) : tr('Place your order')} />
      <View style={s.progressWrap}>
        <View style={s.progressTop}>
          <Text style={s.progressText}>
            {allPlaced ? tr('All done 🎉') : tr('{done} of {total} placed', { done: placedCount, total: plan.stores.length })}
          </Text>
          {totalSaving > 0 && <Text style={s.progressSave}>{tr('Saving {amount}', { amount: rupees(totalSaving) })}</Text>}
        </View>
        <View style={s.progressTrack}>
          <View style={[s.progressFill, { width: `${(placedCount / plan.stores.length) * 100}%` }]} />
        </View>
      </View>
      <ScrollView contentContainerStyle={s.content}>
        {!signedIn && (
          <View style={[s.info, s.guest]}>
            <Lock size={16} color={t.warning} />
            <Text style={[s.infoText, { color: t.warning }]}>
              {tr('You’re not signed in, so these orders won’t be saved to your order history. Sign in from the Account tab to keep track of your savings.')}
            </Text>
          </View>
        )}
        <View style={s.info}>
          <Info size={16} color={t.textMuted} />
          <Text style={s.infoText}>
            {tr('Tap each item to open it in the store’s app and add it to your cart there. Pay in that app, then come back and mark the order placed.')}
          </Text>
        </View>

        {plan.stores.map((sp, idx) => {
          const done = !!placed[sp.storeId];
          return (
            <View key={sp.storeId} style={[s.card, done && s.cardDone]}>
              <View style={s.cardHead}>
                <Text style={s.step}>{idx + 1}</Text>
                <StoreLabel id={sp.storeId} size="body" />
                <Text style={s.cardTotal}>{rupees(sp.total)}</Text>
              </View>
              {sp.lines.map((l) => {
                const key = `${sp.storeId}:${l.product.id}`;
                return (
                  <Pressable key={key} disabled={done} onPress={() => openItem(sp, l.product.id)} style={s.line}>
                    <View style={[s.check, opened[key] && s.checkOn]}>
                      {opened[key] && <Check size={12} color={t.onPrimary} strokeWidth={3} />}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.lineName} numberOfLines={1}>{l.product.name}</Text>
                      <Text style={s.lineMeta}>{l.product.quantity} × {l.quantity} · {rupees(l.total)}</Text>
                    </View>
                    {!done && <ExternalLink size={18} color={t.primary} />}
                  </Pressable>
                );
              })}
              {sp.deliveryFee > 0 && (
                <Text style={s.lineMeta}>{tr('Includes {delivery} delivery + {platform} platform fee', { delivery: rupees(sp.deliveryFee), platform: rupees(sp.platformFee) })}</Text>
              )}
              {done ? (
                <View style={s.doneRow}>
                  <CircleCheck size={18} color={t.primary} />
                  <Text style={s.doneText}>{tr('Order placed on {store}', { store: STORES[sp.storeId].name })}</Text>
                </View>
              ) : (
                <Button variant="secondary" label={tr('I’ve placed the {store} order', { store: STORES[sp.storeId].name })} onPress={() => markPlaced(sp)} />
              )}
            </View>
          );
        })}
      </ScrollView>
      <View style={s.footer}>
        <Button label={allPlaced ? tr('Done') : tr('Finish later')} variant={allPlaced ? 'primary' : 'secondary'} onPress={finish} />
      </View>
    </SafeAreaView>
  );
}

function Header({ title, onClose }: { title: string; onClose: () => void }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.header}>
      <Text style={s.headerTitle}>{title}</Text>
      <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={tr('Close')}><X size={22} color={t.text} /></Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingVertical: space.md },
  headerTitle: { ...font.h2, color: t.text },
  body: { ...font.body, color: t.text },
  content: { padding: space.lg, paddingTop: 0, gap: space.md, paddingBottom: space.xxl },
  info: { flexDirection: 'row', gap: space.sm, padding: space.md, backgroundColor: t.surfaceAlt, borderRadius: radius.md },
  guest: { backgroundColor: t.warningSoft },
  infoText: { ...font.small, color: t.textMuted, flex: 1, lineHeight: 19 },
  card: { backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, padding: space.lg, gap: space.md },
  cardDone: { borderColor: t.primary },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  step: {
    width: 22, height: 22, borderRadius: 11, textAlign: 'center', lineHeight: 22, overflow: 'hidden',
    backgroundColor: t.text, color: t.bg, fontSize: 12, fontWeight: '700',
  },
  cardTotal: { ...font.h3, color: t.text, marginLeft: 'auto' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 4 },
  check: { width: 20, height: 20, borderRadius: 6, borderWidth: 2, borderColor: t.border, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: t.primary, borderColor: t.primary },
  lineName: { ...font.body, color: t.text, fontWeight: '500' },
  lineMeta: { ...font.small, color: t.textMuted },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  doneText: { ...font.body, color: t.primary, fontWeight: '600' },
  progressWrap: { paddingHorizontal: space.lg, paddingBottom: space.md, gap: 8 },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressText: { fontSize: 13, fontWeight: '700', color: t.textMuted },
  progressSave: { fontSize: 13, fontWeight: '800', color: t.primary },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: t.surfaceAlt, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: t.primary },
  footer: { padding: space.lg, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.surface },
}));
