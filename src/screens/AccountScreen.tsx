import { LinearGradient } from 'expo-linear-gradient';
import { BadgeCheck, Bell, Check, Cloud, CloudOff, Globe, Lock, LogOut, MapPin, Pencil, Plus, RefreshCw, RotateCcw, Trash2, UserRound } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddressForm } from '../components/AddressForm';
import { AuthForm } from '../components/AuthForm';
import { UserAvatar } from '../components/UserAvatar';
import { toast } from '../components/Toast';
import { FEATURES } from '../config';
import { displayPhone } from '../lib/phone';
import { reorder } from '../store/cartActions';
import { flushBeforeSignOut, resync, useSyncStore } from '../sync/engine';
import { EditProfileSheet } from './EditProfileSheet';
import { Card, SectionTitle, Segmented, StoreBadge } from '../components/ui';
import { rupees, timeAgo } from '../lib/format';
import { supabase } from '../supabase';
import { useMyOrders, useUserStore, type ThemePref } from '../store/user';
import { STORES } from '../mockData';
import { elevation, font, makeStyles, radius, space, useTheme } from '../theme';
import type { SavedAddress } from '../types';
import { tr, trn, useLanguage } from '../i18n';
import { LANGUAGES } from '../i18n/languages';
import { LanguageSheet } from '../components/LanguageSheet';

export function AccountScreen() {
  const s = useStyles();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const session = useUserStore((st) => st.session);
  const displayName = useUserStore((st) => st.displayName);
  const addresses = useUserStore((st) => st.addresses);
  const activeAddressId = useUserStore((st) => st.activeAddressId);
  const alerts = useUserStore((st) => st.alerts);
  const orders = useMyOrders(); // empty unless signed in
  const themePref = useUserStore((st) => st.themePref);
  const [editing, setEditing] = useState<SavedAddress | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [showAllOrders, setShowAllOrders] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const language = useLanguage();
  const confirmSignOut = () =>
    Alert.alert(tr('Sign out?'), tr('Your addresses, alerts and orders are saved to your account and will be removed from this phone.'), [
      { text: tr('Cancel'), style: 'cancel' },
      {
        text: tr('Sign out'), style: 'destructive', onPress: async () => {
          // Send anything not yet synced first, so nothing is lost
          const unsent = await flushBeforeSignOut();
          if (!unsent) return void supabase.auth.signOut();
          Alert.alert(
            tr('Some changes haven’t synced'),
            trn(unsent, '{count} change couldn’t be saved to your account (you may be offline). It’ll sync next time you sign in on this phone.', '{count} changes couldn’t be saved to your account (you may be offline). They’ll sync next time you sign in on this phone.'),
            [
              { text: tr('Stay signed in'), style: 'cancel' },
              { text: tr('Sign out anyway'), style: 'destructive', onPress: () => void supabase.auth.signOut() },
            ],
          );
        },
      },
    ]);

  const totalSaved = orders.reduce((a, o) => a + o.saved, 0);
  const name = session?.name || displayName || '';

  // Deletes happen immediately with an Undo, instead of an "Are you sure?" popup
  const deleteAddress = (a: SavedAddress) => {
    const { addresses: before, activeAddressId: activeBefore, location: locBefore } = useUserStore.getState();
    useUserStore.getState().deleteAddress(a.id);
    toast(tr('Deleted {label} address', { label: tr(a.label) }), {
      action: { label: tr('Undo'), onPress: () => useUserStore.setState({ addresses: before, activeAddressId: activeBefore, location: locBefore }) },
    });
  };
  const deleteAlert = (productId: string, productName: string) => {
    const before = useUserStore.getState().alerts;
    useUserStore.getState().deleteAlert(productId);
    toast(tr('Removed alert for {product}', { product: productName.length > 24 ? productName.slice(0, 22) + '…' : productName }), {
      action: { label: tr('Undo'), onPress: () => useUserStore.setState({ alerts: before }) },
    });
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <LinearGradient colors={[t.heroFrom, t.heroTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={[s.hero, { paddingTop: insets.top + space.lg }]}>
        <View style={[s.blob, { width: 200, height: 200, right: -60, top: -40 }]} />
        <View style={s.profile}>
          <Pressable disabled={!session} onPress={() => setEditOpen(true)} accessibilityRole="button" accessibilityLabel={tr('Edit profile')}>
            {session ? (
              <UserAvatar size={60} avatar={session.avatar} initial={(name || session.email || 'S')[0].toUpperCase()}
                color={session.avatarColor} style={s.avatarRing} />
            ) : (
              <View style={s.avatar}><UserRound size={26} color="#FFFFFF" /></View>
            )}
            {session && <View style={s.avatarEdit}><Pencil size={10} color={t.heroFrom} strokeWidth={3} /></View>}
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.name} numberOfLines={1}>{session ? name || tr('Shopper') : tr('Welcome!')}</Text>
            {!session && <Text style={s.email}>{tr('Sign in to keep your order history')}</Text>}
            {session?.email ? (
              <View style={s.contactLine}>
                <Text style={s.email} numberOfLines={1}>{session.email}</Text>
                {session.emailVerified && <BadgeCheck size={13} color="#BBF7D0" />}
              </View>
            ) : null}
            {session && (session.phone || session.legacyPhone) ? (
              <View style={s.contactLine}>
                <Text style={s.email}>{displayPhone(session.phone || session.legacyPhone)}</Text>
                {FEATURES.phoneAuth && session.phoneVerified && <BadgeCheck size={13} color="#BBF7D0" />}
              </View>
            ) : null}
          </View>
          {session && (
            <Pressable onPress={confirmSignOut} hitSlop={8} style={s.signOut} accessibilityLabel={tr('Sign out')}>
              <LogOut size={16} color="#FFFFFF" />
            </Pressable>
          )}
        </View>
        {session && (
          <Pressable onPress={() => setEditOpen(true)} style={s.editBtn} accessibilityRole="button">
            <Pencil size={14} color="#FFFFFF" />
            <Text style={s.editText}>{tr('Edit profile')}</Text>
          </Pressable>
        )}
        {session && !session.hasName ? (
          <Pressable onPress={() => setEditOpen(true)} style={s.nudge} accessibilityRole="button">
            <Text style={s.nudgeText}>{tr('Add your name so we know what to call you ›')}</Text>
          </Pressable>
        ) : FEATURES.phoneAuth && session && !session.phone ? (
          <Pressable onPress={() => setEditOpen(true)} style={s.nudge} accessibilityRole="button">
            <Text style={s.nudgeText}>{tr('Add your mobile number to sign in with a one-time code ›')}</Text>
          </Pressable>
        ) : null}
        {session?.pendingEmail ? (
          <Text style={s.pendingHero}>Confirm {session.pendingEmail} from your inbox to finish changing your email.</Text>
        ) : null}
        {session && (
          <View style={s.stats}>
            <Stat label={tr('Saved so far')} value={rupees(totalSaved)} />
            <View style={s.statDivider} />
            <Stat label={tr('Orders')} value={String(orders.length)} />
            <View style={s.statDivider} />
            <Stat label={tr('Alerts')} value={String(alerts.filter((a) => a.isActive).length)} />
          </View>
        )}
      </LinearGradient>

      <View style={s.body}>
      {session && <SyncLine />}
      {!session && (
        <Card style={{ marginTop: space.lg }}>
          <Text style={[s.cardTitle, { marginBottom: 4 }]}>{tr('Sign in')}</Text>
          <Text style={[s.muted, { marginBottom: space.md }]}>{tr('Sign in with your email to save your order history. You can still compare and order without an account.')}</Text>
          <AuthForm />
        </Card>
      )}

      <SectionTitle title={tr('Addresses')} action={
        <Pressable onPress={() => { setEditing(null); setFormOpen(true); }} hitSlop={8} style={s.inline}>
          <Plus size={14} color={t.primary} /><Text style={s.link}>{tr('Add')}</Text>
        </Pressable>
      } />
      <View style={s.list}>
        {addresses.length === 0 && <Text style={[s.muted, s.emptyRow]}>{tr('No saved addresses.')}</Text>}
        {addresses.map((a, i) => {
          const active = a.id === activeAddressId;
          return (
            <Pressable key={a.id} style={[s.row, i > 0 && s.divider]} onPress={() => useUserStore.getState().selectAddress(a.id)}>
              <MapPin size={18} color={active ? t.primary : t.textMuted} />
              <View style={{ flex: 1 }}>
                <View style={s.inline}>
                  <Text style={s.rowTitle}>{tr(a.label)}</Text>
                  {active && <Text style={s.activeTag}>{tr('Delivering here')}</Text>}
                </View>
                <Text style={s.muted} numberOfLines={1}>{a.addressLine}, {a.city} {a.pincode}</Text>
              </View>
              <Pressable onPress={() => { setEditing(a); setFormOpen(true); }} hitSlop={8} accessibilityLabel={tr('Edit address')}>
                <Pencil size={16} color={t.textMuted} />
              </Pressable>
              <Pressable onPress={() => deleteAddress(a)} hitSlop={8} accessibilityLabel={tr('Delete address')}>
                <Trash2 size={16} color={t.textMuted} />
              </Pressable>
            </Pressable>
          );
        })}
      </View>

      <SectionTitle title={tr('Price alerts')} />
      <View style={s.list}>
        {alerts.length === 0 && <Text style={[s.muted, s.emptyRow]}>{tr('Set an alert from any product to hear when its price drops.')}</Text>}
        {alerts.map((a, i) => (
          <View key={a.id} style={[s.row, i > 0 && s.divider]}>
            {a.isActive ? <Bell size={18} color={t.primary} /> : <Check size={18} color={t.textMuted} />}
            <View style={{ flex: 1 }}>
              <Text style={s.rowTitle} numberOfLines={1}>{a.productName}</Text>
              <Text style={s.muted}>{a.isActive ? tr('When ≤ {price}', { price: rupees(a.targetPrice) }) : tr('Hit {price}', { price: rupees(a.targetPrice) })}</Text>
            </View>
            <Pressable onPress={() => deleteAlert(a.productId, a.productName)} hitSlop={8} accessibilityLabel={tr('Delete alert')}>
              <Trash2 size={16} color={t.textMuted} />
            </Pressable>
          </View>
        ))}
      </View>

      <SectionTitle title={tr('Order history')} />
      {!session ? (
        <View style={[s.list, s.lockedBox]}>
          <View style={s.lockIcon}><Lock size={18} color={t.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.rowTitle}>{tr('Sign in to see your orders')}</Text>
            <Text style={s.muted}>{tr('Order history and savings are saved to your account, so only you can see them. Use the sign-in form above.')}</Text>
          </View>
        </View>
      ) : (
      <View style={s.list}>
        {orders.length === 0 && <Text style={[s.muted, s.emptyRow]}>{tr('Orders you place through SmartCart appear here.')}</Text>}
        {(showAllOrders ? orders : orders.slice(0, 5)).map((o, i) => (
          <View key={o.id} style={[s.row, i > 0 && s.divider]}>
            <StoreBadge id={o.storeId} size={34} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.rowTitle}>{STORES[o.storeId].name}</Text>
              <Text style={s.muted} numberOfLines={1}>
                {trn(o.items.length, '{count} item', '{count} items')} · {timeAgo(o.createdAt)}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Text style={s.rowTitle}>{rupees(o.total)}</Text>
              {o.saved > 0 && <Text style={s.saved}>{tr('saved {amount}', { amount: rupees(o.saved) })}</Text>}
              <Pressable onPress={() => reorder(o.items)} hitSlop={8} style={s.again} accessibilityRole="button" accessibilityLabel={tr('Order again')}>
                <RotateCcw size={12} color={t.primary} />
                <Text style={s.againText}>{tr('Order again')}</Text>
              </Pressable>
            </View>
          </View>
        ))}
        {orders.length > 5 && (
          <Pressable onPress={() => setShowAllOrders((v) => !v)} style={[s.row, s.divider, { justifyContent: 'center' }]}>
            <Text style={s.link}>{showAllOrders ? tr('Show less') : tr('Show all {n}', { n: orders.length })}</Text>
          </Pressable>
        )}
      </View>
      )}

      <SectionTitle title={tr('Language')} />
      <Pressable onPress={() => setLangOpen(true)} style={[s.list, s.row, s.langRow]} accessibilityRole="button"
        accessibilityLabel={`${tr('Language')}: ${LANGUAGES.find((l) => l.code === language)?.native}`}>
        <Globe size={18} color={t.textMuted} />
        <View style={{ flex: 1 }}>
          <Text style={s.rowTitle}>{LANGUAGES.find((l) => l.code === language)?.native}</Text>
          {language !== 'en' && <Text style={s.muted}>{LANGUAGES.find((l) => l.code === language)?.english}</Text>}
        </View>
        <Text style={s.link}>{tr('Change')}</Text>
      </Pressable>

      <SectionTitle title={tr('Appearance')} />
      <Segmented<ThemePref>
        value={themePref}
        onChange={(v) => useUserStore.getState().setThemePref(v)}
        options={[{ value: 'system', label: tr('System') }, { value: 'light', label: tr('Light') }, { value: 'dark', label: tr('Dark') }]}
      />

      <SectionTitle title={tr('About prices')} />
      <Text style={s.about}>
        {tr('SmartCart reads live prices from Blinkit for supported areas. Zepto, Instamart and BigBasket block automated price checks, so their prices are estimates (shown with ~) until official data is available. Always check the final price in the store’s app.')}
      </Text>

      </View>
      <AddressForm visible={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
      <EditProfileSheet visible={editOpen} onClose={() => setEditOpen(false)} />
      <LanguageSheet visible={langOpen} onClose={() => setLangOpen(false)} />
    </ScrollView>
  );
}

/** Cloud sync status for the signed-in account; tap to sync now. */
function SyncLine() {
  const s = useStyles();
  const t = useTheme();
  const status = useSyncStore((st) => st.status);
  const lastSyncedAt = useSyncStore((st) => st.lastSyncedAt);
  const message = useSyncStore((st) => st.message);
  const uid = useUserStore((st) => st.session?.id);
  const pending = useSyncStore((st) => st.queue.filter((o) => o.userId === uid).length);
  const { icon, text, color } = (() => {
    switch (status) {
      case 'syncing': return { icon: <RefreshCw size={14} color={t.textMuted} />, text: tr('Syncing…'), color: t.textMuted };
      case 'offline': return { icon: <CloudOff size={14} color={t.warning} />, text: pending ? trn(pending, 'Offline. {count} change will sync when you’re back online', 'Offline. {count} changes will sync when you’re back online') : tr('Offline. Will sync when you’re back online'), color: t.warning };
      case 'not-set-up': return { icon: <CloudOff size={14} color={t.warning} />, text: tr('Cloud sync isn’t set up yet. Your data is saved on this phone'), color: t.warning };
      case 'error': return { icon: <CloudOff size={14} color={t.danger} />, text: message ? tr(message) : tr('Couldn’t sync. Tap to retry'), color: t.danger };
      default: return { icon: <Cloud size={14} color={t.primary} />, text: lastSyncedAt ? tr('Synced to your account') + ' · ' + timeAgo(lastSyncedAt) : tr('Synced to your account'), color: t.primary };
    }
  })();
  return (
    <Pressable onPress={() => void resync()} style={s.syncLine} accessibilityRole="button" accessibilityLabel={`${text}. ${tr('Tap to sync now')}`}>
      {icon}
      <Text style={[s.syncText, { color }]} numberOfLines={2}>{text}</Text>
    </Pressable>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const s = useStyles();
  return (
    <View style={s.stat}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  content: { paddingBottom: space.xxl },
  body: { paddingHorizontal: space.lg },
  hero: { paddingHorizontal: space.lg, paddingBottom: space.xl, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl, overflow: 'hidden' },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.07)' },
  profile: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  name: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.4 },
  email: { fontSize: 13, fontWeight: '500', color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  avatarRing: { borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)' },
  avatarEdit: {
    position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
  },
  editBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, alignSelf: 'flex-start',
    marginTop: space.md, paddingHorizontal: 14, height: 34, borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)',
  },
  editText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  contactLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  nudge: { marginTop: space.sm },
  nudgeText: { fontSize: 12, fontWeight: '700', color: '#BBF7D0' },
  pendingHero: { fontSize: 12, fontWeight: '600', color: '#FFF3DB', marginTop: space.sm },
  signOut: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', alignItems: 'center', marginTop: space.xl, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: radius.md, paddingVertical: space.md },
  stat: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.2)' },
  statValue: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  statLabel: { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.75)', marginTop: 2 },

  cardTitle: { ...font.h3, color: t.text },
  muted: { fontSize: 13, fontWeight: '500', color: t.textMuted },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  link: { fontSize: 13, color: t.primary, fontWeight: '700' },
  list: { backgroundColor: t.surface, borderRadius: radius.lg, paddingHorizontal: space.lg, borderWidth: t.dark ? 1 : 0, borderColor: t.border, ...elevation(t, 1) },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  divider: { borderTopWidth: 1, borderTopColor: t.border },
  rowTitle: { fontSize: 15, color: t.text, fontWeight: '700' },
  activeTag: { fontSize: 10, color: t.primary, fontWeight: '800', backgroundColor: t.primarySoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, overflow: 'hidden' },
  saved: { fontSize: 11, color: t.primary, fontWeight: '700' },
  again: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: t.primarySoft },
  againText: { fontSize: 11, fontWeight: '800', color: t.primary },
  emptyRow: { paddingVertical: space.lg },
  langRow: { paddingHorizontal: space.lg },
  syncLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.lg },
  syncText: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  lockedBox: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.lg },
  lockIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' },
  about: { fontSize: 13, fontWeight: '500', color: t.textMuted, lineHeight: 20 },
}));
