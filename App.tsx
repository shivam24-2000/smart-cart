import {
  PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { ShoppingBag, ShoppingCart, User } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, StatusBar, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ToastHost } from './src/components/Toast';
import { AccountScreen } from './src/screens/AccountScreen';
import { CartScreen } from './src/screens/CartScreen';
import { CheckoutSheet } from './src/screens/CheckoutSheet';
import { LocationSheet } from './src/screens/LocationSheet';
import { Onboarding } from './src/screens/Onboarding';
import { ProductSheet } from './src/screens/ProductSheet';
import { ShopScreen } from './src/screens/ShopScreen';
import { useCartCount, useCartStore } from './src/store/cart';
import { useCatalogSync } from './src/store/catalog';
import { usePriceAlertWatcher } from './src/store/hooks';
import { Tab, useUi } from './src/store/ui';
import { migrateLegacyUserData, toSessionUser, useUserStore } from './src/store/user';
import { supabase } from './src/supabase';
import { onAuthUser, useForegroundSync, useSyncStore } from './src/sync/engine';
import { elevation, makeStyles, radius, space, useTheme } from './src/theme';
import { tr } from './src/i18n';

/** Resolves once persisted cart + user data have been read from storage. */
function useHydrated() {
  const [ready, setReady] = useState(
    () => useUserStore.persist.hasHydrated() && useCartStore.persist.hasHydrated() && useSyncStore.persist.hasHydrated()
  );
  useEffect(() => {
    if (ready) return;
    const check = () => {
      if (useUserStore.persist.hasHydrated() && useCartStore.persist.hasHydrated() && useSyncStore.persist.hasHydrated()) {
        migrateLegacyUserData().finally(() => setReady(true));
      }
    };
    const unsubs = [
      useUserStore.persist.onFinishHydration(check),
      useCartStore.persist.onFinishHydration(check),
      useSyncStore.persist.onFinishHydration(check),
    ];
    check();
    return () => unsubs.forEach((u) => u());
  }, [ready]);
  return ready;
}

/** Update the session and tell account sync. Deferred: Supabase forbids awaiting its own calls inside auth callbacks. */
function applySession(session: { user: any } | null) {
  useUserStore.getState().setSession(session ? toSessionUser(session.user) : null);
  const id = session?.user?.id ?? null;
  setTimeout(() => onAuthUser(id), 0);
}

function useAuthListener() {
  useEffect(() => {
    supabase.auth.getSession()
      .then(({ data }) => applySession(data.session))
      .catch(() => {});
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      applySession(session);
    });
    return () => data.subscription.unsubscribe();
  }, []);
}

export default function App() {
  const hydrated = useHydrated();
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
  });
  const ready = hydrated && (fontsLoaded || !!fontError); // never block the app on a font failure
  return (
    <SafeAreaProvider>
      {ready ? <Root /> : <Blank />}
    </SafeAreaProvider>
  );
}

function Blank() {
  const t = useTheme();
  return <View style={{ flex: 1, backgroundColor: t.bg }} />;
}

/** Android back: return to Shop from other tabs instead of exiting the app. */
function useBackToShop() {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const ui = useUi.getState();
      if (ui.tab !== 'shop') {
        ui.setTab('shop');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);
}

function Root() {
  const onboarded = useUserStore((st) => st.onboarded);
  useAuthListener();
  if (!onboarded) return <><StatusBar barStyle="light-content" /><Onboarding /></>;
  return <Main />;
}

function Main() {
  const s = useStyles();
  const t = useTheme();
  const tab = useUi((st) => st.tab);
  useCatalogSync();
  usePriceAlertWatcher();
  useBackToShop();
  useForegroundSync();

  return (
    <View style={s.root}>
      {/* Shop has a dark green header under the status bar */}
      <StatusBar barStyle={t.dark || tab === 'shop' ? 'light-content' : 'dark-content'} />
      {/* Screens stay mounted so switching tabs is instant and keeps scroll position */}
      <View style={[s.page, tab !== 'shop' && s.hidden]}><ShopScreen /></View>
      <View style={[s.page, tab !== 'cart' && s.hidden]}><CartScreen /></View>
      <View style={[s.page, tab !== 'account' && s.hidden]}><AccountScreen /></View>
      <TabBar />
      <ProductSheet />
      <LocationSheet />
      <CheckoutSheet />
      <ToastHost />
    </View>
  );
}

const TABS: { id: Tab; label: string; Icon: typeof ShoppingBag }[] = [
  { id: 'shop', label: 'Shop', Icon: ShoppingBag },
  { id: 'cart', label: 'Cart', Icon: ShoppingCart },
  { id: 'account', label: 'Account', Icon: User },
];

function TabBar() {
  const s = useStyles();
  const t = useTheme();
  const tab = useUi((st) => st.tab);
  const tapTab = useUi((st) => st.tapTab);
  const count = useCartCount();
  return (
    <SafeAreaView edges={['bottom']} style={s.tabBar}>
      {TABS.map(({ id, label, Icon }) => {
        const active = tab === id;
        const color = active ? t.primary : t.textSubtle;
        return (
          <Pressable key={id} onPress={() => tapTab(id)} style={s.tab} accessibilityRole="tab" accessibilityLabel={tr(label)} accessibilityState={{ selected: active }}>
            <View style={[s.tabIcon, active && s.tabIconActive]}>
              <Icon size={22} color={color} strokeWidth={active ? 2.5 : 2} />
              {id === 'cart' && count > 0 && (
                <View style={s.badge}><Text style={s.badgeText}>{count > 99 ? '99+' : count}</Text></View>
              )}
            </View>
            <Text style={[s.tabLabel, { color }, active && s.tabLabelActive]}>{tr(label)}</Text>
          </Pressable>
        );
      })}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.bg },
  page: { flex: 1 },
  hidden: { display: 'none' },
  tabBar: {
    flexDirection: 'row', backgroundColor: t.surface, paddingHorizontal: space.lg,
    borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    borderTopWidth: t.dark ? 1 : 0, borderColor: t.border, ...elevation(t, 3), shadowOffset: { width: 0, height: -4 },
  },
  tab: { flex: 1, alignItems: 'center', paddingTop: 10, paddingBottom: 6, gap: 2 },
  tabIcon: { width: 56, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tabIconActive: { backgroundColor: t.primarySoft },
  tabLabel: { fontSize: 11, fontWeight: '600' },
  tabLabelActive: { fontWeight: '800' },
  badge: {
    position: 'absolute', top: -2, right: 6, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: t.surface,
  },
  badgeText: { fontSize: 9, fontWeight: '800', color: '#FFFFFF' },
}));
