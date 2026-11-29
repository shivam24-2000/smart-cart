import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { deviceLanguage, type LangCode } from '../i18n/languages';
import { sanitizeAvatar, type AvatarConfig } from '../lib/avatar';
import { PINCODES } from '../mockData';
import type { Location, Order, PriceAlert, SavedAddress } from '../types';

export type ThemePref = 'system' | 'light' | 'dark';

export interface SessionUser {
  id: string;
  name: string;
  email: string;            // '' for accounts created with a mobile number
  emailVerified: boolean;
  phone: string;            // 10 digits, verified via OTP; '' when none
  phoneVerified: boolean;
  avatarColor: string;      // hex, from AVATAR_COLORS
  /** Set while an email change is waiting for confirmation. */
  pendingEmail: string | null;
  /** Set while a new mobile number is waiting for its OTP. */
  pendingPhone: string | null;
  /** Unverified number saved by an older version (profile field), offered as a suggestion. */
  legacyPhone: string;
  /** False until the user has entered a name (mobile sign-ups start without one). */
  hasName: boolean;
  /** Avatar built in the avatar creator; null = show initials. */
  avatar: AvatarConfig | null;
}

export const AVATAR_COLORS = ['#0B8A55', '#2563EB', '#7C3AED', '#DB2777', '#EA580C', '#0891B2'];

/** Map a Supabase auth user to our session shape (profile lives in user_metadata). */
export function toSessionUser(u: any): SessionUser {
  const m = u?.user_metadata ?? {};
  const tenDigits = (v: unknown) => {
    const d = String(v ?? '').replace(/\D/g, '');
    return d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 10 ? d : '';
  };
  const phone = tenDigits(u.phone);
  return {
    id: u.id,
    name: (m.full_name || '').trim() || u.email?.split('@')[0] || 'Shopper',
    email: u.email ?? '',
    emailVerified: !!u.email && !!u.email_confirmed_at,
    phone,
    phoneVerified: !!phone && !!u.phone_confirmed_at,
    avatarColor: AVATAR_COLORS.includes(m.avatar_color) ? m.avatar_color : AVATAR_COLORS[0],
    pendingEmail: u.new_email ?? null,
    pendingPhone: tenDigits(u.new_phone) || null,
    legacyPhone: phone ? '' : tenDigits(m.phone_number),
    hasName: !!(m.full_name || '').trim(),
    avatar: sanitizeAvatar(m.avatar),
  };
}

interface UserState {
  session: SessionUser | null; // from Supabase, never persisted here
  displayName: string;
  location: Location;
  addresses: SavedAddress[];
  activeAddressId: string | null;
  /** Order history per signed-in account (Supabase user id). Guests have none. */
  ordersByUser: Record<string, Order[]>;
  /** Orders saved before history was tied to accounts; claimed by the next sign-in. */
  unclaimedOrders: Order[];
  alerts: PriceAlert[];
  themePref: ThemePref;
  /** App language (defaults to the phone's language when supported). */
  language: LangCode;
  legacyMigrated: boolean;
  onboarded: boolean;
  recentSearches: string[];
  /**
   * Account whose addresses/alerts/orders are currently mirrored on this device.
   * null = the local data belongs to a guest (and is merged into the account at next sign-in).
   */
  syncedUserId: string | null;

  setSession: (s: SessionUser | null) => void;
  setDisplayName: (name: string) => void;
  setLocation: (loc: Location) => void;
  saveAddress: (addr: Omit<SavedAddress, 'id'> & { id?: string }) => void;
  deleteAddress: (id: string) => void;
  selectAddress: (id: string) => void;
  /** Saves orders to the signed-in user's history. Returns false for guests. */
  addOrders: (orders: Order[]) => boolean;
  upsertAlert: (a: Omit<PriceAlert, 'id' | 'createdAt' | 'isActive'>) => void;
  deleteAlert: (productId: string) => void;
  markAlertsFired: (productIds: string[]) => void;
  setThemePref: (p: ThemePref) => void;
  setLanguage: (l: LangCode) => void;
  finishOnboarding: () => void;
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
  /** Remove the signed-out account's data from this device (it lives in the cloud). */
  clearAccountData: () => void;
}

export const useUserStore = create<UserState>()(
  persist(
    (set, get) => ({
      session: null,
      displayName: '',
      location: PINCODES[0],
      addresses: [],
      activeAddressId: null,
      ordersByUser: {},
      unclaimedOrders: [],
      alerts: [],
      themePref: 'system',
      language: deviceLanguage(),
      legacyMigrated: false,
      onboarded: false,
      recentSearches: [],
      syncedUserId: null,

      setSession: (session) => {
        const { unclaimedOrders, ordersByUser } = get();
        if (session && unclaimedOrders.length) {
          const mine = ordersByUser[session.id] ?? [];
          set({ session, unclaimedOrders: [], ordersByUser: { ...ordersByUser, [session.id]: [...mine, ...unclaimedOrders].slice(0, 100) } });
        } else {
          set({ session });
        }
      },
      setDisplayName: (displayName) => set({ displayName }),
      setLocation: (location) => set({ location, activeAddressId: null }),

      saveAddress: (addr) => {
        const { addresses, activeAddressId } = get();
        const id = addr.id ?? `addr-${Date.now()}`;
        const next: SavedAddress = { ...addr, id, addressLine: addr.addressLine.trim() };
        const exists = addresses.some((a) => a.id === id);
        const list = exists ? addresses.map((a) => (a.id === id ? next : a)) : [...addresses, next];
        // Editing the active address, or adding the first one, moves delivery there
        if (id === activeAddressId || list.length === 1) {
          set({ addresses: list, activeAddressId: id, location: { code: next.pincode, city: next.city } });
        } else {
          set({ addresses: list });
        }
      },

      deleteAddress: (id) => {
        const list = get().addresses.filter((a) => a.id !== id);
        set({ addresses: list });
        if (get().activeAddressId === id) {
          const first = list[0];
          set(first
            ? { activeAddressId: first.id, location: { code: first.pincode, city: first.city } }
            : { activeAddressId: null });
        }
      },

      selectAddress: (id) => {
        const a = get().addresses.find((x) => x.id === id);
        if (a) set({ activeAddressId: id, location: { code: a.pincode, city: a.city } });
      },

      addOrders: (orders) => {
        const user = get().session;
        if (!user) return false;
        const mine = get().ordersByUser[user.id] ?? [];
        set({ ordersByUser: { ...get().ordersByUser, [user.id]: [...orders, ...mine].slice(0, 100) } });
        return true;
      },

      upsertAlert: ({ productId, productName, targetPrice }) => {
        const others = get().alerts.filter((a) => a.productId !== productId);
        set({
          alerts: [
            ...others,
            { id: `alert-${productId}`, productId, productName, targetPrice, createdAt: new Date().toISOString(), isActive: true },
          ],
        });
      },
      deleteAlert: (productId) => set({ alerts: get().alerts.filter((a) => a.productId !== productId) }),
      markAlertsFired: (ids) =>
        set({ alerts: get().alerts.map((a) => (ids.includes(a.productId) ? { ...a, isActive: false } : a)) }),

      setThemePref: (themePref) => set({ themePref }),
      setLanguage: (language) => set({ language }),
      finishOnboarding: () => set({ onboarded: true }),
      addRecentSearch: (q) => {
        const term = q.trim();
        if (term.length < 2) return;
        const rest = get().recentSearches.filter((x) => x.toLowerCase() !== term.toLowerCase());
        set({ recentSearches: [term, ...rest].slice(0, 6) });
      },
      clearRecentSearches: () => set({ recentSearches: [] }),
      clearAccountData: () => set({ addresses: [], activeAddressId: null, alerts: [], ordersByUser: {}, syncedUserId: null }),
    }),
    {
      name: 'smartcart-user-v2',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ session, ...rest }) => rest,
      version: 1,
      // v0 kept one device-wide `orders` list; move it aside to be claimed by the next sign-in
      migrate: (persisted: any, version) => {
        if (version < 1 && persisted) {
          persisted.unclaimedOrders = Array.isArray(persisted.orders) ? persisted.orders : [];
          persisted.ordersByUser = {};
          delete persisted.orders;
        }
        return persisted;
      },
    }
  )
);

/**
 * One-time import of data saved by the previous version of the app
 * (addresses, display name, theme, price alerts).
 */
export async function migrateLegacyUserData() {
  const s = useUserStore.getState();
  if (s.legacyMigrated) return;
  try {
    const pairs = await AsyncStorage.multiGet([
      '@saved_addresses', '@active_address_id', '@profile_name', '@profile_prefTheme', '@price_alerts',
    ]);
    const m: Record<string, any> = Object.fromEntries(pairs.map(([k, v]) => [k, v ? safeParse(v) : null]));
    const patch: Partial<UserState> = { legacyMigrated: true };
    if (Array.isArray(m['@saved_addresses']) && s.addresses.length === 0) {
      patch.addresses = m['@saved_addresses'];
      const activeId = m['@active_address_id'];
      const active = patch.addresses!.find((a) => a.id === activeId) ?? patch.addresses![0];
      if (active) {
        patch.activeAddressId = active.id;
        patch.location = { code: active.pincode, city: active.city };
        patch.onboarded = true; // returning user: they already chose a location
      }
    }
    if (typeof m['@profile_name'] === 'string' && !s.displayName) patch.displayName = m['@profile_name'];
    if (['system', 'light', 'dark'].includes(m['@profile_prefTheme'])) patch.themePref = m['@profile_prefTheme'];
    if (Array.isArray(m['@price_alerts']) && s.alerts.length === 0) {
      patch.alerts = m['@price_alerts'].map((a: any) => ({
        id: a.id, productId: a.productId, productName: a.productName,
        targetPrice: a.targetPrice, createdAt: a.createdAt, isActive: a.isActive,
      }));
    }
    useUserStore.setState(patch);
  } catch {
    useUserStore.setState({ legacyMigrated: true });
  }
}

function safeParse(v: string) {
  try { return JSON.parse(v); } catch { return v; }
}

const NO_ORDERS: Order[] = [];
/** The signed-in user's order history; always empty for guests. */
export const useMyOrders = () =>
  useUserStore((s) => (s.session ? s.ordersByUser[s.session.id] ?? NO_ORDERS : NO_ORDERS));
