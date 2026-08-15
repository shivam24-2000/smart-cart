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
  StatusBar,
  Dimensions,
  Platform,
  Animated,
  Pressable,
  Alert,
  Switch,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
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
  Trophy,
  Target,
  TrendingDown,
  History,
  Crown,
  Wallet,
  Eye,
  EyeOff,
  Mail,
  Lock,
  Home,
  Briefcase,
  Trash2,
  Edit,
} from 'lucide-react-native';
import { supabase } from './src/supabase';
import { GroceryItem, PINCODES, STORES } from './src/mockData';
import { CartItem, optimizeSplitCart, optimizeSingleStores } from './src/components/SmartOptimizer';
import {
  fetchProducts,
  fetchFlashDeals,
  fetchPriceHistory,
  FlashDeal,
  PriceHistoryPoint,
} from './src/api';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── SavedAddress Interface ──────────────────────────────────────────────
export interface SavedAddress {
  id: string;
  label: 'Home' | 'Work' | 'Other';
  addressLine: string;
  pincode: string;
  city: string;
}

const DEFAULT_ADDRESSES: SavedAddress[] = [
  {
    id: 'addr-1',
    label: 'Home',
    addressLine: 'Flat 402, Sunshine Apartment, Koramangala',
    pincode: '560001',
    city: 'Bangalore (Central)',
  },
  {
    id: 'addr-2',
    label: 'Work',
    addressLine: '12th Floor, Tech Hub, Connaught Place',
    pincode: '110001',
    city: 'New Delhi (Connaught Place)',
  },
];


const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const CARD_WIDTH = (SCREEN_WIDTH - 48) / 2;

// ─── useUserLocation hook ──────────────────────────────────────────────
type LocationState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'denied' }
  | { status: 'error'; message: string }
  | { status: 'resolved'; pincode: { code: string; city: string } };

function useUserLocation() {
  const [locState, setLocState] = useState<LocationState>({ status: 'idle' });

  const requestLocation = useCallback(async () => {
    setLocState({ status: 'loading' });
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocState({ status: 'denied' });
        return null;
      }

      // Try last known position first (works on simulator if location was ever set)
      let pos = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000 });

      // If no cached position, try live with a timeout race
      if (!pos) {
        pos = await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Lowest }),
          new Promise<null>((_, reject) =>
            setTimeout(() => reject(new Error('TIMEOUT')), 8000)
          ),
        ]) as Location.LocationObject;
      }

      const [geo] = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });

      const postalCode = geo.postalCode ?? '';
      const parts: string[] = [];
      if (geo.district || geo.subregion) parts.push((geo.district || geo.subregion)!);
      if (geo.city || geo.region) parts.push((geo.city || geo.region)!);
      const city = parts.join(', ') || geo.name || 'Current Location';

      const resolved = { code: postalCode || '000000', city };
      setLocState({ status: 'resolved', pincode: resolved });
      return resolved;
    } catch (e: any) {
      const raw: string = e?.message ?? '';
      // kCLErrorDomain error 0 = simulator has no GPS fix
      const isSimulatorError = raw.includes('kCLErrorDomain') || raw.includes('Cannot obtain') || raw === 'TIMEOUT';
      const message = isSimulatorError
        ? 'No GPS fix. On simulator: Features → Location → Custom Location. On device: enable Location Services.'
        : raw || 'Could not get location';
      setLocState({ status: 'error', message });
      return null;
    }
  }, []);

  return { locState, requestLocation };
}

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opacity, translateY]); // 'delay' intentionally omitted — animation should only run once on mount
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

// ─── Login Screen ──────────────────────────────────────────────────────────
function LoginScreen({ onLogin, compact = false }: { onLogin: (name: string, email: string) => void; compact?: boolean }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardTranslate = useRef(new Animated.Value(40)).current;
  const logoScale = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(logoScale, { toValue: 1, friction: 5, useNativeDriver: true }),
      Animated.timing(cardOpacity, { toValue: 1, duration: 500, delay: 300, useNativeDriver: true }),
      Animated.spring(cardTranslate, { toValue: 0, friction: 7, delay: 300, useNativeDriver: true }),
    ]).start();
  }, []);

  const DEMO_EMAIL = 'demo@smartcart.in';
  const DEMO_PASSWORD = 'smartcart123';

  const handleSubmit = useCallback(async () => {
    setError('');
    if (!email.trim() || !password.trim() || (isSignUp && !name.trim())) {
      setError('Please fill in all fields.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    setLoading(true);

    if (isSignUp) {
      if (!/^[^@]+@[^@]+\.[^@]+$/.test(email)) {
        setError('Enter a valid email address.');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setLoading(false);
        return;
      }

      const { data, error: supaError } = await supabase.auth.signUp({
        email: email.trim(),
        password: password.trim(),
        options: {
          data: { full_name: name.trim() },
        },
      });

      setLoading(false);

      if (supaError) {
        setError(supaError.message);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // Supabase auto-signs in on sign up if email confirmation is off.
      // The onAuthStateChange listener in App will handle the rest.

    } else {
      // Sign In
      const { data, error: supaError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: password.trim(),
      });

      setLoading(false);

      if (supaError) {
        setError(supaError.message);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // The onAuthStateChange listener in App will handle setting isLoggedIn.
    }
  }, [email, password, name, isSignUp]);

  const formContent = (
    <Animated.View style={[
      loginStyles.card,
      compact && { backgroundColor: 'transparent', borderWidth: 0, padding: 16 },
      { opacity: cardOpacity, transform: [{ translateY: cardTranslate }] }
    ]}>
      {/* Mode toggle */}
      <View style={loginStyles.toggleRow}>
        {(['Sign In', 'Sign Up'] as const).map((mode, i) => {
          const active = (mode === 'Sign In') === !isSignUp;
          return (
            <TouchableOpacity
              key={mode}
              style={[loginStyles.toggleBtn, active && loginStyles.toggleBtnActive]}
              onPress={() => { Haptics.selectionAsync(); setIsSignUp(i === 1); setError(''); }}
              activeOpacity={0.8}
            >
              <Text style={[loginStyles.toggleText, active && loginStyles.toggleTextActive]}>{mode}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Name field (sign up only) */}
      {isSignUp && (
        <View style={loginStyles.inputWrap}>
          <User size={16} color="#4B5563" style={{ marginRight: 10 }} />
          <TextInput
            style={loginStyles.input}
            placeholder="Full name"
            placeholderTextColor="#4B5563"
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            returnKeyType="next"
          />
        </View>
      )}

      {/* Email */}
      <View style={loginStyles.inputWrap}>
        <Mail size={16} color="#4B5563" style={{ marginRight: 10 }} />
        <TextInput
          style={loginStyles.input}
          placeholder="Email address"
          placeholderTextColor="#4B5563"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          returnKeyType="next"
        />
      </View>

      {/* Password */}
      <View style={loginStyles.inputWrap}>
        <Lock size={16} color="#4B5563" style={{ marginRight: 10 }} />
        <TextInput
          style={[loginStyles.input, { flex: 1 }]}
          placeholder="Password"
          placeholderTextColor="#4B5563"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPw}
          returnKeyType="done"
          onSubmitEditing={handleSubmit}
        />
        <TouchableOpacity onPress={() => setShowPw((p) => !p)} activeOpacity={0.7}>
          {showPw ? <EyeOff size={16} color="#4B5563" /> : <Eye size={16} color="#4B5563" />}
        </TouchableOpacity>
      </View>

      {/* Error */}
      {!!error && (
        <View style={loginStyles.errorBox}>
          <Text style={loginStyles.errorText}>{error}</Text>
        </View>
      )}

      {/* Demo autofill hint */}
      {!isSignUp && (
        <TouchableOpacity
          onPress={() => { setEmail(DEMO_EMAIL); setPassword(DEMO_PASSWORD); }}
          activeOpacity={0.7}
        >
          <Text style={loginStyles.demoHint}>Tap to autofill demo · demo@smartcart.in</Text>
        </TouchableOpacity>
      )}

      {/* Submit */}
      <TouchableOpacity
        style={[loginStyles.submitBtn, loading && { opacity: 0.7 }]}
        onPress={handleSubmit}
        activeOpacity={0.85}
        disabled={loading}
      >
        <Text style={loginStyles.submitText}>
          {loading ? 'Please wait…' : isSignUp ? 'Create Account 🚀' : 'Sign In →'}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );

  if (compact) {
    return <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>{formContent}</View>;
  }

  return (
    <View style={loginStyles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#020510" />

      {/* Background glow blobs */}
      <View style={loginStyles.glowTop} />
      <View style={loginStyles.glowBottom} />

      {/* Logo */}
      <Animated.View style={[loginStyles.logoWrap, { transform: [{ scale: logoScale }] }]}>
        <View style={loginStyles.logoRing}>
          <Image
            source={require('./assets/logo.png')}
            style={{ width: 76, height: 76, borderRadius: 38 }}
          />
        </View>
        <Text style={loginStyles.logoTitle}>SmartCart</Text>
        <Text style={loginStyles.logoSub}>Compare. Save. Repeat.</Text>
      </Animated.View>

      {formContent}

      <Text style={loginStyles.footer}>SmartCart · Grocery Price Intelligence</Text>
    </View>
  );
}

const loginStyles = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: '#020510',
    alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 24,
  },
  glowTop: {
    position: 'absolute', top: -120, right: -80,
    width: 320, height: 320, borderRadius: 160,
    backgroundColor: 'rgba(56,189,248,0.12)',
  },
  glowBottom: {
    position: 'absolute', bottom: -100, left: -80,
    width: 280, height: 280, borderRadius: 140,
    backgroundColor: 'rgba(167,139,250,0.10)',
  },
  logoWrap: { alignItems: 'center', marginBottom: 36 },
  logoRing: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: 'rgba(56,189,248,0.1)',
    borderWidth: 2, borderColor: 'rgba(56,189,248,0.35)',
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 12,
    shadowColor: '#38BDF8', shadowOpacity: 0.4, shadowRadius: 16, elevation: 8,
  },
  logoTitle: { fontSize: 28, fontWeight: '900', color: '#ffffff', letterSpacing: -0.5 },
  logoSub: { fontSize: 13, color: '#4B5563', marginTop: 4, fontWeight: '500' },
  card: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 24, borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.15)',
    padding: 24, gap: 14,
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 20, elevation: 12,
  },
  toggleRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12, padding: 4, marginBottom: 4,
  },
  toggleBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  toggleBtnActive: { backgroundColor: 'rgba(56,189,248,0.15)', borderWidth: 1, borderColor: 'rgba(56,189,248,0.3)' },
  toggleText: { fontSize: 14, fontWeight: '600', color: '#4B5563' },
  toggleTextActive: { color: '#38BDF8', fontWeight: '800' },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 14, paddingVertical: 14,
  },
  input: { flex: 1, color: '#ffffff', fontSize: 15, fontWeight: '500', padding: 0 },
  errorBox: {
    backgroundColor: 'rgba(239,68,68,0.1)', borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 8,
    borderWidth: 1, borderColor: 'rgba(239,68,68,0.25)',
  },
  errorText: { color: '#EF4444', fontSize: 13, fontWeight: '600' },
  demoHint: { color: '#4B5563', fontSize: 11, textAlign: 'center', fontWeight: '500', textDecorationLine: 'underline' },
  submitBtn: {
    backgroundColor: '#38BDF8', borderRadius: 14,
    paddingVertical: 16, alignItems: 'center', marginTop: 4,
    shadowColor: '#38BDF8', shadowOpacity: 0.35, shadowRadius: 12, elevation: 6,
  },
  submitText: { color: '#020510', fontSize: 16, fontWeight: '900', letterSpacing: 0.2 },
  footer: { color: '#1E293B', fontSize: 11, marginTop: 32, fontWeight: '500' },
});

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

// ─── ADDRESS FORM MODAL (LOCAL STATE TO PREVENT WHOLE APP LAG) ──────────
interface AddressFormModalProps {
  visible: boolean;
  editingAddress: SavedAddress | null;
  onClose: () => void;
  onSave: (label: 'Home' | 'Work' | 'Other', addressLine: string, pincode: { code: string; city: string }) => void;
}

function AddressFormModal({ visible, editingAddress, onClose, onSave }: AddressFormModalProps) {
  const [formLabel, setFormLabel] = useState<'Home' | 'Work' | 'Other'>('Home');
  const [formAddressLine, setFormAddressLine] = useState('');
  const [formPincode, setFormPincode] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formLandmark, setFormLandmark] = useState('');
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [gpsError, setGpsError] = useState('');
  const [pinLookupStatus, setPinLookupStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const gpsPulse = useRef(new Animated.Value(1)).current;
  const gpsCheckAnim = useRef(new Animated.Value(0)).current;

  // Reset form when modal opens
  useEffect(() => {
    if (visible) {
      if (editingAddress) {
        setFormLabel(editingAddress.label);
        setFormAddressLine(editingAddress.addressLine);
        setFormPincode(editingAddress.pincode);
        setFormCity(editingAddress.city);
        setFormLandmark('');
      } else {
        setFormLabel('Home');
        setFormAddressLine('');
        setFormPincode('');
        setFormCity('');
        setFormLandmark('');
      }
      setGpsStatus('idle');
      setGpsError('');
      setPinLookupStatus('idle');
    }
  }, [visible, editingAddress]);

  // GPS button pulse animation
  useEffect(() => {
    if (gpsStatus === 'loading') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(gpsPulse, { toValue: 0.5, duration: 500, useNativeDriver: true }),
          Animated.timing(gpsPulse, { toValue: 1, duration: 500, useNativeDriver: true }),
        ])
      ).start();
    } else {
      gpsPulse.stopAnimation();
      gpsPulse.setValue(1);
    }
    if (gpsStatus === 'done') {
      Animated.spring(gpsCheckAnim, { toValue: 1, friction: 5, useNativeDriver: true }).start();
    } else {
      gpsCheckAnim.setValue(0);
    }
  }, [gpsStatus, gpsPulse, gpsCheckAnim]);

  // ── Auto-lookup city from Indian Postal API when 6-digit pincode is entered ──
  useEffect(() => {
    if (formPincode.length !== 6) {
      // Reset lookup state while user is still typing
      if (pinLookupStatus !== 'idle') setPinLookupStatus('idle');
      return;
    }
    let cancelled = false;
    setPinLookupStatus('loading');
    fetch(`https://api.postalpincode.in/pincode/${formPincode}`)
      .then((r) => r.json())
      .then((data: any[]) => {
        if (cancelled) return;
        const result = data?.[0];
        if (result?.Status === 'Success' && result.PostOffice?.length > 0) {
          const po = result.PostOffice[0];
          // Build city label: "District, State" (e.g. "Bangalore, Karnataka")
          const cityLabel = [po.District, po.State].filter(Boolean).join(', ');
          setFormCity(cityLabel);
          setPinLookupStatus('done');
        } else {
          setPinLookupStatus('error');
        }
      })
      .catch(() => {
        if (!cancelled) setPinLookupStatus('error');
      });
    return () => { cancelled = true; };
  }, [formPincode]);

  // Detect location via GPS + reverse geocoding
  const detectLocation = async () => {
    setGpsStatus('loading');
    setGpsError('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      // 1. Request permission - OS will show native dialog if not already granted
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsStatus('error');
        setGpsError('Location permission denied. Enable it in Settings > Privacy > Location Services.');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }

      // 2. Get coordinates (cached first, then live with timeout)
      let pos = await Location.getLastKnownPositionAsync({ maxAge: 3 * 60 * 1000 });
      if (!pos) {
        pos = await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          new Promise<null>((_, reject) =>
            setTimeout(() => reject(new Error('TIMEOUT')), 12000)
          ),
        ]) as Location.LocationObject;
      }

      // 3. Reverse geocode to get address components
      const [geo] = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });

      // Build a readable street address from geocode
      const addrParts: string[] = [];
      if (geo.streetNumber) addrParts.push(geo.streetNumber);
      if (geo.street) addrParts.push(geo.street);
      if (geo.district && !geo.street?.includes(geo.district)) addrParts.push(geo.district);
      else if (geo.subregion) addrParts.push(geo.subregion);

      const cityLabel =
        [geo.city, geo.region].filter(Boolean).join(', ') ||
        geo.name || 'Current Location';

      // Only overwrite fields the user has not already filled in
      if (addrParts.length > 0 && !formAddressLine.trim()) {
        setFormAddressLine(addrParts.join(', '));
      }
      if (geo.postalCode) setFormPincode(geo.postalCode.replace(/\D/g, '').slice(0, 6));
      setFormCity(cityLabel);

      setGpsStatus('done');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e: any) {
      const raw: string = e?.message ?? '';
      const isTimeout = raw === 'TIMEOUT';
      const isSimulator = raw.includes('kCLErrorDomain') || raw.includes('Cannot obtain');
      setGpsStatus('error');
      setGpsError(
        isTimeout || isSimulator
          ? 'No GPS fix. On simulator: Features > Location > Custom Location. On device: enable Location Services.'
          : raw || 'Could not detect location. Please enter manually.'
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleSave = () => {
    if (!formAddressLine.trim()) {
      Alert.alert('Missing Address', 'Please enter your flat/house/street details.');
      return;
    }
    const cleanPin = formPincode.trim().replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      Alert.alert('Invalid Pincode', 'Please enter a valid 6-digit pincode.');
      return;
    }
    if (!formCity.trim()) {
      Alert.alert('Missing City', 'Please enter your city or area name.');
      return;
    }
    const fullAddress = formLandmark.trim()
      ? `${formAddressLine.trim()}, Near ${formLandmark.trim()}`
      : formAddressLine.trim();
    onSave(formLabel, fullAddress, { code: cleanPin, city: formCity.trim() });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.formOverlay}>
        <TouchableOpacity style={{ flex: 1 }} onPress={onClose} />
        <View style={styles.formSheet}>
          <View style={styles.sheetHandle} />
          <Text style={styles.formTitle}>
            {editingAddress ? '✏️ Edit Address' : '🏠 Add New Address'}
          </Text>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 40 }}
          >
            {/* ─ GPS Detect Button ─ */}
            <TouchableOpacity
              style={[
                addrFormStyles.gpsBtn,
                gpsStatus === 'done' && addrFormStyles.gpsBtnDone,
                gpsStatus === 'error' && addrFormStyles.gpsBtnError,
                gpsStatus === 'loading' && { opacity: 0.75 },
              ]}
              onPress={detectLocation}
              disabled={gpsStatus === 'loading'}
              activeOpacity={0.82}
            >
              <Animated.View style={{ opacity: gpsPulse }}>
                <MapPin
                  size={20}
                  color={
                    gpsStatus === 'done' ? '#10B981' :
                      gpsStatus === 'error' ? '#F59E0B' : '#38BDF8'
                  }
                />
              </Animated.View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={[
                  addrFormStyles.gpsBtnTitle,
                  gpsStatus === 'done' && { color: '#10B981' },
                  gpsStatus === 'error' && { color: '#F59E0B' },
                ]}>
                  {gpsStatus === 'loading' ? 'Detecting your location...' :
                    gpsStatus === 'done' ? 'Location detected — edit if needed' :
                      gpsStatus === 'error' ? 'GPS failed — enter manually' :
                        'Use My Current Location'}
                </Text>
                <Text style={addrFormStyles.gpsBtnSub}>
                  {gpsStatus === 'loading' ? 'Requesting permission & getting GPS fix' :
                    gpsStatus === 'done' ? 'Address, pincode & city auto-filled from GPS' :
                      gpsStatus === 'error' ? gpsError :
                        'Tap to auto-fill address, pincode & city'}
                </Text>
              </View>
              {gpsStatus === 'idle' && <ChevronRight size={14} color="#38BDF8" />}
              {gpsStatus === 'done' && (
                <Animated.View style={[
                  { transform: [{ scale: gpsCheckAnim }] },
                  addrFormStyles.gpsCheckBubble,
                ]}>
                  <Check size={13} color="#10B981" />
                </Animated.View>
              )}
            </TouchableOpacity>

            {/* OR divider */}
            <View style={addrFormStyles.dividerRow}>
              <View style={addrFormStyles.dividerLine} />
              <Text style={addrFormStyles.dividerText}>OR FILL MANUALLY</Text>
              <View style={addrFormStyles.dividerLine} />
            </View>

            {/* ─ Label ─ */}
            <Text style={styles.formLabelText}>Address Label</Text>
            <View style={styles.labelButtonRow}>
              {(['Home', 'Work', 'Other'] as const).map((label) => {
                const isSelected = formLabel === label;
                const emoji = label === 'Home' ? '🏠' : label === 'Work' ? '💼' : '📍';
                return (
                  <TouchableOpacity
                    key={label}
                    style={[styles.labelBtn, isSelected && styles.labelBtnActive]}
                    onPress={() => { Haptics.selectionAsync(); setFormLabel(label); }}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.labelBtnText, isSelected && styles.labelBtnTextActive]}>
                      {emoji} {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* ─ Street Address ─ */}
            <Text style={styles.formLabelText}>Street Address *</Text>
            <TextInput
              style={styles.formInput}
              placeholder="Flat/House No., Building, Street, Colony..."
              placeholderTextColor="#64748B"
              value={formAddressLine}
              onChangeText={setFormAddressLine}
              multiline
              numberOfLines={3}
            />

            {/* ─ Landmark ─ */}
            <Text style={styles.formLabelText}>
              Landmark{' '}
              <Text style={{ color: '#4B5563', fontWeight: '500', textTransform: 'none', letterSpacing: 0 }}>{'(optional)'}</Text>
            </Text>
            <View style={addrFormStyles.inlineInput}>
              <Tag size={14} color="#64748B" style={{ marginRight: 8 }} />
              <TextInput
                style={{ flex: 1, color: '#ffffff', fontSize: 14 }}
                placeholder="Near park, metro, school, mall..."
                placeholderTextColor="#64748B"
                value={formLandmark}
                onChangeText={setFormLandmark}
                returnKeyType="next"
              />
            </View>

            {/* ─ Pincode + City (two-column) ─ */}
            <View style={addrFormStyles.twoColRow}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={styles.formLabelText}>Pincode *</Text>
                <View style={[
                  addrFormStyles.inlineInput,
                  formPincode.length === 6 && { borderColor: 'rgba(16,185,129,0.45)' },
                ]}>
                  <TextInput
                    style={{ flex: 1, color: '#ffffff', fontSize: 15, fontWeight: '700', letterSpacing: 2 }}
                    placeholder="000000"
                    placeholderTextColor="#64748B"
                    value={formPincode}
                    onChangeText={(t) => setFormPincode(t.replace(/\D/g, '').slice(0, 6))}
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                  {formPincode.length === 6 && <Check size={13} color="#10B981" />}
                </View>
              </View>

              <View style={{ flex: 2 }}>
                <Text style={styles.formLabelText}>
                  City / Area *{' '}
                  {pinLookupStatus === 'loading' && (
                    <Text style={{ color: '#38BDF8', fontWeight: '500', fontSize: 9, letterSpacing: 0 }}>fetching...</Text>
                  )}
                  {pinLookupStatus === 'done' && (
                    <Text style={{ color: '#10B981', fontWeight: '500', fontSize: 9, letterSpacing: 0 }}>auto-filled</Text>
                  )}
                  {pinLookupStatus === 'error' && (
                    <Text style={{ color: '#F59E0B', fontWeight: '500', fontSize: 9, letterSpacing: 0 }}>unknown pincode</Text>
                  )}
                </Text>
                <View style={[
                  addrFormStyles.inlineInput,
                  pinLookupStatus === 'loading' && { borderColor: 'rgba(56,189,248,0.35)' },
                  pinLookupStatus === 'done' && { borderColor: 'rgba(16,185,129,0.35)' },
                ]}>
                  <TextInput
                    style={{ flex: 1, color: '#ffffff', fontSize: 14 }}
                    placeholder={
                      pinLookupStatus === 'loading'
                        ? 'Looking up...'
                        : pinLookupStatus === 'error'
                          ? 'Enter city manually'
                          : 'City or area name'
                    }
                    placeholderTextColor={pinLookupStatus === 'loading' ? '#38BDF8' : '#64748B'}
                    value={formCity}
                    onChangeText={(t) => { setFormCity(t); setPinLookupStatus('idle'); }}
                    returnKeyType="done"
                    editable={pinLookupStatus !== 'loading'}
                  />
                  {pinLookupStatus === 'done' && <Check size={13} color="#10B981" />}
                </View>
              </View>
            </View>

            {/* ─ Actions ─ */}
            <View style={[styles.formActionRow, { marginTop: 20 }]}>
              <TouchableOpacity style={[styles.formBtn, styles.formCancelBtn]} onPress={onClose}>
                <Text style={styles.formCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.formBtn, styles.formSaveBtn]} onPress={handleSave}>
                <Text style={styles.formSaveBtnText}>Save Address</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// Styles scoped to AddressFormModal
const addrFormStyles = StyleSheet.create({
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(56,189,248,0.06)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.28)',
    padding: 14,
    marginBottom: 4,
  },
  gpsBtnDone: {
    backgroundColor: 'rgba(16,185,129,0.06)',
    borderColor: 'rgba(16,185,129,0.32)',
  },
  gpsBtnError: {
    backgroundColor: 'rgba(245,158,11,0.06)',
    borderColor: 'rgba(245,158,11,0.28)',
  },
  gpsBtnTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#38BDF8',
    marginBottom: 2,
  },
  gpsBtnSub: {
    fontSize: 11,
    color: '#4B5563',
    lineHeight: 15,
  },
  gpsCheckBubble: {
    backgroundColor: 'rgba(16,185,129,0.15)',
    borderRadius: 12,
    padding: 5,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
    gap: 8,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.05)' },
  dividerText: { fontSize: 9, color: '#374151', fontWeight: '800', letterSpacing: 1 },
  inlineInput: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 4,
  },
  twoColRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
});

// ─── SKELETON CARD (module-level so hooks are stable) ──────────────────────────
function SkeletonCard({ delay }: { delay: number }) {
  const shimmer = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 900, delay, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 900, useNativeDriver: true }),
      ])
    ).start();
  }, [shimmer]);
  const opacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.85] });
  return (
    <Animated.View style={{ opacity, width: '47%', backgroundColor: '#111827', borderRadius: 16, padding: 12 }}>
      <View style={{ width: '100%', height: 120, backgroundColor: '#1E293B', borderRadius: 10, marginBottom: 10 }} />
      <View style={{ height: 10, backgroundColor: '#1E293B', borderRadius: 5, marginBottom: 6, width: '50%' }} />
      <View style={{ height: 13, backgroundColor: '#1E293B', borderRadius: 5, marginBottom: 6, width: '85%' }} />
      <View style={{ height: 10, backgroundColor: '#1E293B', borderRadius: 5, width: '35%' }} />
    </Animated.View>
  );
}

// ─── PRODUCT CARD (memoized to prevent full-list re-renders) ─────────────
interface ProductCardProps {
  item: GroceryItem;
  cartCount: number;
  isWished: boolean;
  index: number;
  onPress: (item: GroceryItem) => void;
  onAddToCart: (item: GroceryItem) => void;
  onRemoveFromCart: (id: string) => void;
  onToggleWishlist: (id: string) => void;
}

const ProductCard = React.memo(function ProductCard({
  item,
  cartCount,
  isWished,
  index,
  onPress,
  onAddToCart,
  onRemoveFromCart,
  onToggleWishlist,
}: ProductCardProps) {
  // Compute best deal and price range once per card render, not per list render
  const { bestDeal, prices } = useMemo(() => {
    let bestStore = '';
    let lowestPrice = Infinity;
    const storeEntries = Object.entries(item.stores);
    for (const [key, d] of storeEntries) {
      if (d.inStock && d.price < lowestPrice) { lowestPrice = d.price; bestStore = key; }
    }
    if (!bestStore) {
      for (const [key, d] of storeEntries) {
        if (d.price < lowestPrice) { lowestPrice = d.price; bestStore = key; }
      }
    }
    const ps = storeEntries.map(([, d]) => d.price);
    return {
      bestDeal: { storeId: bestStore, storeName: STORES[bestStore]?.name || 'N/A', price: lowestPrice, color: STORES[bestStore]?.color || '#ffffff' },
      prices: ps,
    };
  }, [item.stores]);

  const savings = Math.round(((Math.max(...prices) - bestDeal.price) / Math.max(...prices)) * 100);
  const sparkData = prices;

  return (
    <FadeCard delay={Math.min(index * 40, 300)} style={styles.productCardWrapper}>
      <TouchableOpacity
        style={[styles.productCard, cartCount > 0 && styles.productCardInCart]}
        onPress={() => onPress(item)}
        activeOpacity={0.88}
      >
        {/* Wishlist button */}
        <TouchableOpacity style={styles.wishBtn} onPress={() => onToggleWishlist(item.id)}>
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
              <TouchableOpacity style={styles.stepBtn} onPress={() => onRemoveFromCart(item.id)}>
                <Minus size={11} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.stepCount}>{cartCount}</Text>
              <TouchableOpacity style={styles.stepBtn} onPress={() => onAddToCart(item)}>
                <Plus size={11} color="#fff" />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.addBtn} onPress={() => onAddToCart(item)}>
              <Plus size={12} color="#0B0F19" style={{ marginRight: 2 }} />
              <Text style={styles.addBtnText}>Add</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    </FadeCard>
  );
});

// ─── MAIN APP ────────────────────────────────────────────────────────────
export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [showAuthModal, setShowAuthModal] = useState(false);  // soft-gate login prompt
  const [welcomeToast, setWelcomeToast] = useState<string | null>(null); // post-login toast
  const [currentUser, setCurrentUser] = useState<{ name: string; email: string } | null>(null);
  const [selectedPincode, setSelectedPincode] = useState(PINCODES[0]);
  const { locState, requestLocation } = useUserLocation();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [preferredStoreMap, setPreferredStoreMap] = useState<Record<string, string>>({});
  const [wishlist, setWishlist] = useState<Set<string>>(new Set());
  const [selectedProduct, setSelectedProduct] = useState<GroceryItem | null>(null);
  const [isPincodeModalVisible, setIsPincodeModalVisible] = useState(false);
  const [isCartModalVisible, setIsCartModalVisible] = useState(false);
  const [isProfileVisible, setIsProfileVisible] = useState(false);
  const [optimizationStrategy, setOptimizationStrategy] = useState<'split' | 'single'>('single');
  const [totalSaved, setTotalSaved] = useState(0);
  const [notificationShown, setNotificationShown] = useState(false);
  const [orderCount, setOrderCount] = useState(0);

  // ─ Profile preferences ─────────────────────────────────────────
  const [prefPriceAlerts, setPrefPriceAlerts] = useState(true);
  const [prefFlashAlerts, setPrefFlashAlerts] = useState(true);
  const [prefSplitCart, setPrefSplitCart] = useState(false);

  // ─ Profile interactive state ────────────────────────────────────
  const [profileName, setProfileName] = useState('Shivam Singhal');
  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState('Shivam Singhal');
  const [selectedAvatar, setSelectedAvatar] = useState('https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_1.png');
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [profileTab, setProfileTab] = useState<'overview' | 'analytics' | 'wishlist' | 'activity' | 'settings'>('overview');
  const [achievementToast, setAchievementToast] = useState<{ label: string; desc: string; icon: string; unlocked: boolean } | null>(null);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [savingsGoal, setSavingsGoal] = useState(500);   // user-adjustable weekly goal
  const [goalSet, setGoalSet] = useState(false);          // if user ever tapped +/-

  // ─ Saved Addresses State ────────────────────────────────────────
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [activeAddressId, setActiveAddressId] = useState<string | null>(null);
  const [isSavedAddressesModalVisible, setIsSavedAddressesModalVisible] = useState(false);
  const [isAddressFormVisible, setIsAddressFormVisible] = useState(false);
  const [editingAddress, setEditingAddress] = useState<SavedAddress | null>(null);
  const [modalSource, setModalSource] = useState<'home' | 'cart' | 'profile'>('home');

  // ─ Profile animation ───────────────────────────────────────────
  const profileSlideAnim = useRef(new Animated.Value(0)).current;
  const profileFadeAnim = useRef(new Animated.Value(0)).current;
  const tierProgressAnim = useRef(new Animated.Value(0)).current;
  const statAnim0 = useRef(new Animated.Value(0)).current;
  const statAnim1 = useRef(new Animated.Value(0)).current;
  const statAnim2 = useRef(new Animated.Value(0)).current;
  const achievementToastAnim = useRef(new Animated.Value(0)).current;
  const achievementToastSlide = useRef(new Animated.Value(40)).current;
  const avatarBounce = useRef(new Animated.Value(1)).current;
  const sparkleAnim = useRef(new Animated.Value(0)).current;
  const goalPulse = useRef(new Animated.Value(1)).current;
  const welcomeToastAnim = useRef(new Animated.Value(0)).current; // opacity
  const welcomeToastSlide = useRef(new Animated.Value(-60)).current; // slide from top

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
  const isPollingRef = useRef(false);

  // ─ UX state ─────────────────────────────────────────────────────
  // Debounced search: raw input updates instantly for the TextInput,
  // but filtering only runs after 250ms of no typing.
  const [searchInput, setSearchInput] = useState('');
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearchChange = useCallback((text: string) => {
    setSearchInput(text);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => setSearchQuery(text), 250);
  }, []);

  // Cart-add confirmation toast
  const [cartToast, setCartToast] = useState<string | null>(null);
  const cartToastAnim = useRef(new Animated.Value(0)).current;
  const cartToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showCartToast = useCallback((name: string) => {
    if (cartToastTimer.current) clearTimeout(cartToastTimer.current);
    setCartToast(name);
    cartToastAnim.setValue(0);
    Animated.sequence([
      Animated.spring(cartToastAnim, { toValue: 1, friction: 6, useNativeDriver: true }),
      Animated.delay(1400),
      Animated.timing(cartToastAnim, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start(() => setCartToast(null));
  }, [cartToastAnim]);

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

  // Auth initialization
  useEffect(() => {
    supabase.auth.getSession()
      .then(({ data: { session } }) => {
        if (session) {
          setIsLoggedIn(true);
          const name = session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'User';
          setCurrentUser({ name, email: session.user.email! });
          setProfileName(name);
        }
      })
      .catch((err) => {
        console.warn('Supabase session load failed:', err);
      })
      .finally(() => {
        setIsAuthLoading(false);
      });


    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        setIsLoggedIn(true);
        const name = session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'User';
        setCurrentUser({ name, email: session.user.email! });
        setProfileName(name);

        // Only show welcome toast on actual sign-in, not on session restore
        if (event === 'SIGNED_IN') {
          setShowAuthModal(false);
          const firstName = name.split(' ')[0];
          setWelcomeToast(`Welcome back, ${firstName}! 👋`);
          welcomeToastAnim.setValue(0);
          welcomeToastSlide.setValue(-60);
          Animated.parallel([
            Animated.timing(welcomeToastAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
            Animated.spring(welcomeToastSlide, { toValue: 0, friction: 7, useNativeDriver: true }),
          ]).start();
          setTimeout(() => {
            Animated.parallel([
              Animated.timing(welcomeToastAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
              Animated.timing(welcomeToastSlide, { toValue: -60, duration: 200, useNativeDriver: true }),
            ]).start(() => setWelcomeToast(null));
          }, 2800);
        }
      } else {
        setIsLoggedIn(false);
        setCurrentUser(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // ─ Saved Addresses Functions ────────────────────────────────────
  useEffect(() => {
    const loadAddresses = async () => {
      try {
        const stored = await AsyncStorage.getItem('@saved_addresses');
        const activeId = await AsyncStorage.getItem('@active_address_id');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            setSavedAddresses(parsed);
            if (activeId) {
              setActiveAddressId(activeId);
              const activeAddr = parsed.find(a => a.id === activeId);
              if (activeAddr) {
                setSelectedPincode({ code: activeAddr.pincode, city: activeAddr.city });
              }
            } else if (parsed.length > 0) {
              setActiveAddressId(parsed[0].id);
              setSelectedPincode({ code: parsed[0].pincode, city: parsed[0].city });
            }
          } else {
            // Corrupted JSON (not an array), reset to defaults
            setSavedAddresses(DEFAULT_ADDRESSES);
            setActiveAddressId(DEFAULT_ADDRESSES[0].id);
            setSelectedPincode({ code: DEFAULT_ADDRESSES[0].pincode, city: DEFAULT_ADDRESSES[0].city });
            await AsyncStorage.setItem('@saved_addresses', JSON.stringify(DEFAULT_ADDRESSES));
            await AsyncStorage.setItem('@active_address_id', DEFAULT_ADDRESSES[0].id);
          }
        } else {
          setSavedAddresses(DEFAULT_ADDRESSES);
          setActiveAddressId(DEFAULT_ADDRESSES[0].id);
          setSelectedPincode({ code: DEFAULT_ADDRESSES[0].pincode, city: DEFAULT_ADDRESSES[0].city });
          await AsyncStorage.setItem('@saved_addresses', JSON.stringify(DEFAULT_ADDRESSES));
          await AsyncStorage.setItem('@active_address_id', DEFAULT_ADDRESSES[0].id);
        }
      } catch (err) {
        console.error('Error loading saved addresses, resetting to default:', err);
        // Self-heal: set defaults
        setSavedAddresses(DEFAULT_ADDRESSES);
        setActiveAddressId(DEFAULT_ADDRESSES[0].id);
        setSelectedPincode({ code: DEFAULT_ADDRESSES[0].pincode, city: DEFAULT_ADDRESSES[0].city });
        AsyncStorage.setItem('@saved_addresses', JSON.stringify(DEFAULT_ADDRESSES)).catch(() => { });
        AsyncStorage.setItem('@active_address_id', DEFAULT_ADDRESSES[0].id).catch(() => { });
      }
    };
    loadAddresses();
  }, []);

  const saveAddresses = async (addresses: SavedAddress[]) => {
    try {
      setSavedAddresses(addresses);
      await AsyncStorage.setItem('@saved_addresses', JSON.stringify(addresses));
    } catch (err) {
      console.error('Error saving addresses:', err);
    }
  };

  const openSavedAddressesModal = (source: 'home' | 'cart' | 'profile') => {
    setModalSource(source);
    if (source === 'cart') {
      setIsCartModalVisible(false);
    } else if (source === 'profile') {
      setIsProfileVisible(false);
    }
    setTimeout(() => {
      setIsSavedAddressesModalVisible(true);
    }, 150);
  };

  const openAddressForm = (addr: SavedAddress | null) => {
    setEditingAddress(addr);
    setIsSavedAddressesModalVisible(false);
    setTimeout(() => {
      setIsAddressFormVisible(true);
    }, 150);
  };

  const closeAddressForm = () => {
    setIsAddressFormVisible(false);
    setEditingAddress(null);
    setTimeout(() => {
      setIsSavedAddressesModalVisible(true);
    }, 150);
  };

  const handleSelectAddress = async (address: SavedAddress) => {
    try {
      setActiveAddressId(address.id);
      setSelectedPincode({ code: address.pincode, city: address.city });
      await AsyncStorage.setItem('@active_address_id', address.id);
      setIsSavedAddressesModalVisible(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // Return to source modal
      if (modalSource === 'cart') {
        setTimeout(() => setIsCartModalVisible(true), 150);
      } else if (modalSource === 'profile') {
        setTimeout(() => setIsProfileVisible(true), 150);
      }
    } catch (err) {
      console.error('Error setting active address:', err);
    }
  };

  const handleCloseSavedAddresses = () => {
    setIsSavedAddressesModalVisible(false);
    if (modalSource === 'cart') {
      setTimeout(() => setIsCartModalVisible(true), 150);
    } else if (modalSource === 'profile') {
      setTimeout(() => setIsProfileVisible(true), 150);
    }
  };

  const handleSaveAddress = async (label: 'Home' | 'Work' | 'Other', addressLine: string, pincode: { code: string; city: string }) => {
    let updatedList: SavedAddress[];
    if (editingAddress) {
      updatedList = savedAddresses.map((addr) => {
        if (addr.id === editingAddress.id) {
          return {
            ...addr,
            label,
            addressLine: addressLine.trim(),
            pincode: pincode.code,
            city: pincode.city,
          };
        }
        return addr;
      });
      if (editingAddress.id === activeAddressId) {
        setSelectedPincode({ code: pincode.code, city: pincode.city });
      }
    } else {
      const newAddress: SavedAddress = {
        id: `addr-${Date.now()}`,
        label,
        addressLine: addressLine.trim(),
        pincode: pincode.code,
        city: pincode.city,
      };
      updatedList = [...savedAddresses, newAddress];
      if (updatedList.length === 1) {
        setActiveAddressId(newAddress.id);
        setSelectedPincode({ code: newAddress.pincode, city: newAddress.city });
        await AsyncStorage.setItem('@active_address_id', newAddress.id);
      }
    }

    await saveAddresses(updatedList);
    setIsAddressFormVisible(false);
    setEditingAddress(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // Reopen list
    setTimeout(() => {
      setIsSavedAddressesModalVisible(true);
    }, 150);
  };

  const handleDeleteAddress = async (id: string) => {
    Alert.alert(
      'Delete Address',
      'Are you sure you want to delete this address?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const updatedList = savedAddresses.filter((addr) => addr.id !== id);
            await saveAddresses(updatedList);
            if (activeAddressId === id) {
              if (updatedList.length > 0) {
                setActiveAddressId(updatedList[0].id);
                setSelectedPincode({ code: updatedList[0].pincode, city: updatedList[0].city });
                await AsyncStorage.setItem('@active_address_id', updatedList[0].id);
              } else {
                setActiveAddressId(null);
                await AsyncStorage.removeItem('@active_address_id');
              }
            }
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          },
        },
      ]
    );
  };

  // Keep stable refs to latest callbacks so the polling interval never needs to restart
  // when the pincode changes (which would recreate loadProducts and cause double intervals).
  const loadProductsRef = useRef(loadProducts);
  const loadFlashDealsRef = useRef(loadFlashDeals);
  useEffect(() => { loadProductsRef.current = loadProducts; }, [loadProducts]);
  useEffect(() => { loadFlashDealsRef.current = loadFlashDeals; }, [loadFlashDeals]);

  // 60-second auto-poll — guarded so concurrent fetches never pile up.
  // Empty dep array: interval is created once and always calls through the refs above.
  useEffect(() => {
    pollTimerRef.current = setInterval(async () => {
      if (isPollingRef.current) return;
      isPollingRef.current = true;
      try {
        await Promise.all([loadProductsRef.current(true), loadFlashDealsRef.current()]);
      } finally {
        isPollingRef.current = false;
      }
    }, 60 * 1000);
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally empty — uses refs above to always get latest callbacks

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

  // Load history when product detail opens or preferred store changes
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

    const preferredStoreId = preferredStoreMap[selectedProduct.id];
    const targetStore = (preferredStoreId && selectedProduct.stores[preferredStoreId as keyof typeof selectedProduct.stores])
      ? preferredStoreId
      : bestStore;

    setProductHistory([]); // trigger loading placeholder
    fetchPriceHistory(selectedProduct.id, targetStore, selectedPincode.code)
      .then(setProductHistory)
      .catch(() => setProductHistory([]));
  }, [selectedProduct, selectedPincode.code, preferredStoreMap]);

  // Cart helpers
  const addToCart = useCallback((product: GroceryItem) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    showCartToast(product.name);
    setCart((prev) => {
      const ex = prev.find((i) => i.product.id === product.id);
      if (ex) return prev.map((i) => i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i);
      return [...prev, { product, quantity: 1 }];
    });
  }, [showCartToast]);

  const removeFromCart = useCallback((productId: string) => {
    Haptics.selectionAsync();
    setCart((prev) => {
      const ex = prev.find((i) => i.product.id === productId);
      if (ex && ex.quantity > 1) return prev.map((i) => i.product.id === productId ? { ...i, quantity: i.quantity - 1 } : i);
      return prev.filter((i) => i.product.id !== productId);
    });
  }, []);

  const togglePreferredStore = useCallback((productId: string, storeId: string) => {
    Haptics.selectionAsync();
    setPreferredStoreMap((prev) => {
      const next = { ...prev };
      if (next[productId] === storeId) {
        delete next[productId];
      } else {
        next[productId] = storeId;
      }
      return next;
    });
  }, []);

  // O(1) cart count lookups — avoids O(n) scan per product card on every render
  const cartCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) map.set(item.product.id, item.quantity);
    return map;
  }, [cart]);

  const getCartCount = useCallback((productId: string) => cartCountMap.get(productId) ?? 0, [cartCountMap]);

  const toggleWishlist = useCallback((productId: string) => {
    Haptics.selectionAsync();
    setWishlist((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }, []);

  // Best deal helper — wrapped in useCallback so identity is stable across renders,
  // preventing listHeader useMemo from invalidating on every render cycle.
  const getBestDeal = useCallback((product: GroceryItem) => {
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
  }, []);

  // Optimizer
  const splitCartResults = useMemo(() => optimizeSplitCart(cart, preferredStoreMap), [cart, preferredStoreMap]);
  const singleStoreResults = useMemo(() => optimizeSingleStores(cart, preferredStoreMap), [cart, preferredStoreMap]);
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
    // Gate: must be signed in to place an order
    if (!isLoggedIn) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setIsCartModalVisible(false);
      setShowAuthModal(true);
      return;
    }
    setTotalSaved((prev) => prev + orderSavings);
    setOrderCount((prev) => prev + 1);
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
  }, [totalSaved, notificationShown]);

  // Profile open/close animation
  useEffect(() => {
    if (isProfileVisible) {
      tierProgressAnim.setValue(0);
      statAnim0.setValue(0);
      statAnim1.setValue(0);
      statAnim2.setValue(0);
      Animated.parallel([
        Animated.spring(profileSlideAnim, { toValue: 1, friction: 8, tension: 60, useNativeDriver: true }),
        Animated.timing(profileFadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(300),
          Animated.spring(tierProgressAnim, { toValue: membershipTier.progress, friction: 6, useNativeDriver: true }),
        ]),
        Animated.stagger(80, [
          Animated.spring(statAnim0, { toValue: 1, friction: 7, useNativeDriver: true }),
          Animated.spring(statAnim1, { toValue: 1, friction: 7, useNativeDriver: true }),
          Animated.spring(statAnim2, { toValue: 1, friction: 7, useNativeDriver: true }),
        ]),
      ]).start();
    } else {
      profileSlideAnim.setValue(0);
      profileFadeAnim.setValue(0);
      setProfileTab('overview');
      setIsEditingName(false);
      setShowAvatarPicker(false);
    }
  }, [isProfileVisible]);

  // Achievement toast helper
  const showAchievementToast = useCallback((ach: { label: string; desc: string; icon: string; unlocked: boolean }) => {
    setAchievementToast(ach);
    achievementToastAnim.setValue(0);
    achievementToastSlide.setValue(40);
    Animated.parallel([
      Animated.timing(achievementToastAnim, { toValue: 1, duration: 250, useNativeDriver: true }),
      Animated.spring(achievementToastSlide, { toValue: 0, friction: 7, useNativeDriver: true }),
    ]).start();
    setTimeout(() => {
      Animated.parallel([
        Animated.timing(achievementToastAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
        Animated.timing(achievementToastSlide, { toValue: 40, duration: 200, useNativeDriver: true }),
      ]).start(() => setAchievementToast(null));
    }, 2500);
  }, []);

  // Avatar long-press → sparkle burst
  const longPressAvatar = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    sparkleAnim.setValue(0);
    Animated.sequence([
      Animated.timing(sparkleAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
      Animated.timing(sparkleAnim, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [sparkleAnim]);

  // Savings-goal adjust with pulse animation
  const adjustGoal = useCallback((delta: number) => {
    Haptics.selectionAsync();
    setSavingsGoal(prev => Math.max(100, prev + delta));
    setGoalSet(true);
    goalPulse.setValue(0.85);
    Animated.spring(goalPulse, { toValue: 1, friction: 4, useNativeDriver: true }).start();
  }, [goalPulse]);

  // Avatar tap bounce
  const bounceAvatar = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.sequence([
      Animated.spring(avatarBounce, { toValue: 0.88, friction: 4, useNativeDriver: true }),
      Animated.spring(avatarBounce, { toValue: 1.08, friction: 4, useNativeDriver: true }),
      Animated.spring(avatarBounce, { toValue: 1, friction: 5, useNativeDriver: true }),
    ]).start();
    setShowAvatarPicker(true);
  }, []);

  // Membership tier logic
  const membershipTier = useMemo(() => {
    if (totalSaved >= 500) return { name: 'Platinum', color: '#A78BFA', icon: '👑', next: null, progress: 1 };
    if (totalSaved >= 200) return { name: 'Gold', color: '#F59E0B', icon: '🥇', next: 500, progress: (totalSaved - 200) / 300 };
    if (totalSaved >= 50) return { name: 'Silver', color: '#94A3B8', icon: '🥈', next: 200, progress: (totalSaved - 50) / 150 };
    return { name: 'Bronze', color: '#CD7F32', icon: '🥉', next: 50, progress: totalSaved / 50 };
  }, [totalSaved]);

  // Achievements
  const achievements = useMemo(() => [
    { id: 'first_save', label: 'First Save', desc: 'Saved money for the first time', icon: '💰', unlocked: totalSaved > 0 },
    { id: 'deal_hunter', label: 'Deal Hunter', desc: 'Added 3+ items to wishlist', icon: '🎯', unlocked: wishlist.size >= 3 },
    { id: 'optimizer', label: 'Optimizer', desc: 'Used Smart Optimizer once', icon: '⚡', unlocked: orderCount >= 1 },
    { id: 'century', label: '₹100 Club', desc: 'Saved ₹100 or more total', icon: '🏆', unlocked: totalSaved >= 100 },
    { id: 'loyal', label: 'Loyal Shopper', desc: 'Placed 3+ orders', icon: '🌟', unlocked: orderCount >= 3 },
    { id: 'wishmaster', label: 'Wish Master', desc: '5+ items in wishlist', icon: '❤️', unlocked: wishlist.size >= 5 },
  ], [totalSaved, wishlist.size, orderCount]);

  // Mock weekly savings data
  const weeklySavings = useMemo(() => {
    const base = [12, 8, 24, 5, 18, 30, Math.max(totalSaved % 40, 4)];
    return base;
  }, [totalSaved]);

  const mockOrders = useMemo(() => {
    if (orderCount === 0) return [];
    return Array.from({ length: Math.min(orderCount, 3) }, (_, i) => ({
      id: `ORD-${1000 + i}`,
      items: 3 + i,
      store: ['Blinkit', 'Zepto', 'Swiggy Instamart'][i % 3],
      total: 180 + i * 45,
      saved: 18 + i * 8,
      date: ['Today', 'Yesterday', '2 days ago'][i],
    }));
  }, [orderCount]);

  const activeAddress = useMemo(() => {
    if (!activeAddressId || !Array.isArray(savedAddresses)) return null;
    return savedAddresses.find(a => a.id === activeAddressId) || null;
  }, [activeAddressId, savedAddresses]);

  // ─ Memoized FlatList header ──────────────────────────────────────
  // NOTE: must be above ALL conditional returns to keep hook count stable.
  const listHeader = useMemo(() => (
    <>
      {/* ─── CATEGORY PILLS ─── */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryRow}>
        {['All', '🥦 Fruits & Veg', '🥛 Dairy & Bread', '🍟 Snacks', '🌾 Staples', '🥤 Beverages'].map((cat) => {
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
  ), [selectedCategory, searchQuery, flashDealItems, flashTimer, items.length, isLoading, lastUpdated, getBestDeal]);

  // ─ Memoized renderItem ───────────────────────────────────────────
  // Also above all conditional returns for the same reason.
  const renderItem = useCallback(({ item, index }: { item: GroceryItem; index: number }) => (
    <ProductCard
      item={item}
      index={index}
      cartCount={getCartCount(item.id)}
      isWished={wishlist.has(item.id)}
      onPress={setSelectedProduct}
      onAddToCart={addToCart}
      onRemoveFromCart={removeFromCart}
      onToggleWishlist={toggleWishlist}
    />
  ), [getCartCount, wishlist, addToCart, removeFromCart, toggleWishlist]);

  if (showSplash || isAuthLoading) return <SplashScreen onDone={() => setShowSplash(false)} />;


  const cartTotal = optimizationStrategy === 'split' ? splitCartResults.grandTotal : cheapestSingleStore?.grandTotal ?? 0;
  const totalCartItems = cart.reduce((s, i) => s + i.quantity, 0);



  // ─ Skeleton loading screen ──────────────────────────────────────
  if (isLoading && allProducts.length === 0) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.container}>
          <StatusBar barStyle="light-content" backgroundColor="#080C14" />
          {/* Mini header */}
          <View style={[styles.header, { paddingBottom: 8 }]}>
            <Text style={styles.brandTitle}>SmartCart 🛒</Text>
          </View>
          {fetchError ? (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }}>
              <Text style={{ fontSize: 36, marginBottom: 12 }}>📡</Text>
              <Text style={[styles.brandTitle, { fontSize: 17, marginBottom: 6, textAlign: 'center' }]}>Couldn't reach the backend</Text>
              <Text style={{ color: '#4B5563', fontSize: 12, textAlign: 'center', marginBottom: 8 }}>{fetchError}</Text>
              <Text style={{ color: '#374151', fontSize: 11, textAlign: 'center', marginBottom: 20 }}>cd backend && node server.js</Text>
              <TouchableOpacity
                onPress={() => loadProducts()}
                style={{ backgroundColor: '#38BDF8', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 32 }}
              >
                <Text style={{ color: '#0B0F19', fontWeight: '900', fontSize: 14 }}>Retry →</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ flex: 1, padding: 12 }}>
              <Text style={{ color: '#4B5563', fontSize: 11, marginBottom: 12, marginLeft: 4 }}>Fetching live prices…</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {[0, 120, 240, 360, 0, 120].map((delay, i) => (
                  <SkeletonCard key={i} delay={delay} />
                ))}
              </View>
            </View>
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#080C14" />
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >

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
                <TouchableOpacity style={styles.pincodeSelector} onPress={() => openSavedAddressesModal('home')}>
                  <MapPin size={13} color="#38BDF8" />
                  <Text style={styles.pincodeText}>
                    {activeAddress ? activeAddress.label : selectedPincode.code}
                  </Text>
                  <ChevronDown size={11} color="#94A3B8" />
                </TouchableOpacity>

                {/* Profile / Sign In */}
                <TouchableOpacity
                  style={isLoggedIn ? styles.profileAvatarBtn : styles.signInHeaderBtn}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    if (isLoggedIn) {
                      setIsProfileVisible(true);
                    } else {
                      setShowAuthModal(true);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  {isLoggedIn ? (
                    selectedAvatar.startsWith('http') ? (
                      <Image source={{ uri: selectedAvatar }} style={{ width: 30, height: 30 }} />
                    ) : (
                      <Text style={{ fontSize: 16 }}>{selectedAvatar}</Text>
                    )
                  ) : (
                    <>
                      <LogOut size={13} color="#38BDF8" style={{ transform: [{ scaleX: -1 }] }} />
                      <Text style={styles.signInHeaderText}>Sign In</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* Search */}
            <View style={styles.searchContainer}>
              <Search size={16} color={searchInput.length > 0 ? '#38BDF8' : '#94A3B8'} style={{ marginRight: 8 }} />
              <TextInput
                placeholder="Search milk, apples, chips..."
                placeholderTextColor="#4B5563"
                style={styles.searchInput}
                value={searchInput}
                onChangeText={handleSearchChange}
                returnKeyType="search"
                clearButtonMode="never"
              />
              {searchInput.length > 0 && (
                <TouchableOpacity
                  onPress={() => { setSearchInput(''); setSearchQuery(''); Haptics.selectionAsync(); }}
                  style={{ padding: 4 }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <View style={{ backgroundColor: '#374151', borderRadius: 10, width: 20, height: 20, justifyContent: 'center', alignItems: 'center' }}>
                    <X size={12} color="#94A3B8" />
                  </View>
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
            ListHeaderComponent={listHeader}
            // Performance: limit off-screen renders and batch sizes
            windowSize={5}
            maxToRenderPerBatch={6}
            initialNumToRender={6}
            updateCellsBatchingPeriod={50}
            removeClippedSubviews={true}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                {searchQuery ? (
                  <>
                    <Text style={{ fontSize: 40, marginBottom: 12 }}>🔍</Text>
                    <Text style={styles.emptyText}>No results for "{searchQuery}"</Text>
                    <Text style={styles.emptySubtext}>Try a different spelling or browse a category below</Text>
                    <TouchableOpacity
                      onPress={() => { setSearchInput(''); setSearchQuery(''); Haptics.selectionAsync(); }}
                      style={{ marginTop: 16, backgroundColor: 'rgba(56,189,248,0.12)', borderRadius: 20, paddingVertical: 10, paddingHorizontal: 22, borderWidth: 1, borderColor: 'rgba(56,189,248,0.3)' }}
                    >
                      <Text style={{ color: '#38BDF8', fontWeight: '700', fontSize: 13 }}>Clear Search</Text>
                    </TouchableOpacity>
                    <View style={{ marginTop: 24, gap: 8 }}>
                      {['milk', 'tomato', 'rice', 'chips', 'butter'].map((s) => (
                        <TouchableOpacity
                          key={s}
                          onPress={() => { const v = s; setSearchInput(v); setSearchQuery(v); }}
                          style={{ backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' }}
                        >
                          <Text style={{ color: '#94A3B8', fontSize: 13 }}>🔎 Try "{s}"</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                ) : (
                  <>
                    <AlertTriangle size={40} color="#374151" />
                    <Text style={styles.emptyText}>No products in this category</Text>
                    <Text style={styles.emptySubtext}>Try a different filter above</Text>
                  </>
                )}
              </View>
            }
            renderItem={renderItem}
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
            <Animated.View style={[styles.overlay, { opacity: profileFadeAnim }]}>
              <TouchableOpacity style={{ flex: 1 }} onPress={() => setIsProfileVisible(false)} />
              <Animated.View
                style={[
                  styles.profileSheet,
                  { transform: [{ translateY: profileSlideAnim.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }) }] }
                ]}
              >
                {/* Drag handle */}
                <View style={styles.sheetHandle} />

                <ScrollView showsVerticalScrollIndicator={false} bounces>

                  {/* ══ HERO HEADER ══ */}
                  <View style={[styles.profileHeroGradient, { borderBottomColor: membershipTier.color + '30' }]}>
                    <View style={styles.profileDecorCircle1} />
                    <View style={styles.profileDecorCircle2} />

                    {/* Tappable Avatar with emoji */}
                    <TouchableOpacity onPress={bounceAvatar} onLongPress={longPressAvatar} activeOpacity={0.85}>
                      <Animated.View style={[styles.profileAvatarRing, { borderColor: membershipTier.color + '80', transform: [{ scale: avatarBounce }], overflow: 'hidden' }]}>
                        <View style={[styles.profileAvatar, { backgroundColor: membershipTier.color + '18', overflow: 'hidden' }]}>
                          {selectedAvatar.startsWith('http') ? (
                            <Image source={{ uri: selectedAvatar }} style={{ width: 72, height: 72 }} />
                          ) : (
                            <Text style={{ fontSize: 36 }}>{selectedAvatar}</Text>
                          )}
                        </View>
                        <View style={[styles.profileAvatarBadge, { borderColor: membershipTier.color + '50' }]}>
                          <Text style={styles.profileAvatarBadgeText}>{membershipTier.icon}</Text>
                        </View>
                      </Animated.View>
                    </TouchableOpacity>
                    <Text style={{ fontSize: 10, color: '#38BDF8', marginTop: 4, marginBottom: 10, fontWeight: '600' }}>Tap • Hold for ✨</Text>

                    {/* Sparkle burst overlay */}
                    <Animated.Text
                      style={[
                        { position: 'absolute', fontSize: 28, top: 16 },
                        { opacity: sparkleAnim, transform: [{ scale: sparkleAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.5, 1.4, 0.8] }) }] },
                      ]}
                      pointerEvents="none"
                    >
                      ✨
                    </Animated.Text>

                    {/* Editable name */}
                    {isEditingName ? (
                      <View style={styles.nameEditRow}>
                        <TextInput
                          value={editNameValue}
                          onChangeText={setEditNameValue}
                          style={styles.nameEditInput}
                          autoFocus
                          maxLength={24}
                          placeholderTextColor="#4B5563"
                          selectTextOnFocus
                        />
                        <TouchableOpacity
                          style={styles.nameEditConfirm}
                          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setProfileName(editNameValue.trim() || profileName); setIsEditingName(false); }}
                        >
                          <Check size={14} color="#10B981" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.nameEditCancel}
                          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setEditNameValue(profileName); setIsEditingName(false); }}
                        >
                          <X size={14} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.nameRow}
                        onPress={() => { setEditNameValue(profileName); setIsEditingName(true); }}
                        activeOpacity={0.75}
                      >
                        <Text style={styles.profileName}>{profileName}</Text>
                        <View style={styles.nameEditIcon}>
                          <Text style={{ fontSize: 10 }}>✏️</Text>
                        </View>
                      </TouchableOpacity>
                    )}

                    {/* Tier badge */}
                    <View style={[styles.profileTierBadge, { borderColor: membershipTier.color + '60', backgroundColor: membershipTier.color + '12' }]}>
                      <Crown size={11} color={membershipTier.color} />
                      <Text style={[styles.profileTierText, { color: membershipTier.color }]}> {membershipTier.name} Member</Text>
                    </View>

                    <Text style={styles.profileLocation}>{selectedPincode.city} · {selectedPincode.code}</Text>

                    {/* Animated tier progress bar */}
                    {membershipTier.next ? (
                      <View style={styles.tierProgressContainer}>
                        <View style={[styles.tierProgressTrack, { overflow: 'hidden' }]}>
                          <Animated.View style={[
                            styles.tierProgressFill,
                            {
                              width: '100%',
                              backgroundColor: membershipTier.color,
                              transform: [{ scaleX: tierProgressAnim }],
                            }
                          ]} />
                        </View>
                        <Text style={styles.tierProgressText}>
                          {Math.round(membershipTier.progress * 100)}% to {membershipTier.next === 200 ? 'Gold 🥇' : membershipTier.next === 500 ? 'Platinum 👑' : 'Silver 🥈'} — ₹{Math.round((1 - membershipTier.progress) * (membershipTier.next === 200 ? 150 : membershipTier.next === 500 ? 300 : 50))} to go
                        </Text>
                      </View>
                    ) : (
                      <Text style={[styles.tierProgressText, { color: membershipTier.color }]}>✦ Max Tier Reached! You're Platinum 👑</Text>
                    )}
                  </View>

                  {/* ══ TAB BAR ══ */}
                  <View style={styles.profileTabBar}>
                    {(['overview', 'analytics', 'wishlist', 'activity', 'settings'] as const).map((tab) => (
                      <TouchableOpacity
                        key={tab}
                        style={[styles.profileTab, profileTab === tab && styles.profileTabActive]}
                        onPress={() => { Haptics.selectionAsync(); setProfileTab(tab); }}
                        activeOpacity={0.75}
                      >
                        <Text style={[styles.profileTabText, profileTab === tab && styles.profileTabTextActive, { fontSize: 10 }]}>
                          {tab === 'overview' ? '👤 Overview' : tab === 'analytics' ? '📊 Analytics' : tab === 'wishlist' ? '❤️ Wishlist' : tab === 'activity' ? '🕐 Activity' : '⚙️ Settings'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {/* ══ QUICK ACTIONS ══ */}
                  <View style={styles.quickActionsRow}>
                    {([
                      { icon: '🛒', label: 'Go Shop', color: '#10B981', onPress: () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setIsProfileVisible(false); } },
                      { icon: '❤️', label: 'Wishlist', color: '#F43F5E', onPress: () => { Haptics.selectionAsync(); setProfileTab('wishlist'); } },
                      { icon: '📊', label: 'Analytics', color: '#38BDF8', onPress: () => { Haptics.selectionAsync(); setProfileTab('analytics'); } },
                      { icon: '⚙️', label: 'Settings', color: '#A78BFA', onPress: () => { Haptics.selectionAsync(); setProfileTab('settings'); } },
                    ] as { icon: string; label: string; color: string; onPress: () => void }[]).map((a) => (
                      <TouchableOpacity key={a.label} style={[styles.quickActionChip, { borderColor: a.color + '55' }]} onPress={a.onPress} activeOpacity={0.7}>
                        <Text style={{ fontSize: 16 }}>{a.icon}</Text>
                        <Text style={[styles.quickActionLabel, { color: a.color }]}>{a.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {/* ══ ANIMATED STATS ROW ══ */}
                  <View style={styles.profileStatsRow}>
                    {[
                      { anim: statAnim0, icon: <Wallet size={16} color="#10B981" />, val: `₹${totalSaved}`, label: 'Total Saved', color: '#10B981', onPress: () => setProfileTab('overview') },
                      { anim: statAnim1, icon: <Heart size={16} color="#F43F5E" />, val: `${wishlist.size}`, label: 'Wishlist', color: '#F43F5E', onPress: () => setProfileTab('overview') },
                      { anim: statAnim2, icon: <ShoppingCart size={16} color="#38BDF8" />, val: `${orderCount}`, label: 'Orders', color: '#38BDF8', onPress: () => setProfileTab('activity') },
                    ].map((stat, i) => (
                      <TouchableOpacity key={i} style={styles.profileStatCard} onPress={stat.onPress} activeOpacity={0.7}>
                        <Animated.View style={[
                          { alignItems: 'center' },
                          { transform: [{ scale: stat.anim }, { translateY: stat.anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }], opacity: stat.anim }
                        ]}>
                          <View style={{ marginBottom: 4 }}>{stat.icon}</View>
                          <Text style={[styles.profileStatValue, { color: stat.color }]}>{stat.val}</Text>
                          <Text style={styles.profileStatLabel}>{stat.label}</Text>
                        </Animated.View>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {/* ══ TAB: OVERVIEW ══ */}
                  {profileTab === 'overview' && (
                    <>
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
                                  activeOpacity={0.8}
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

                      {/* Savings summary */}
                      <View style={styles.profileSection}>
                        <View style={styles.profileSectionHeader}>
                          <TrendingDown size={14} color="#10B981" />
                          <Text style={styles.profileSectionTitle}> Savings Summary</Text>
                        </View>
                        <View style={styles.savingsCard}>
                          {[
                            { label: 'Lifetime Savings', val: `₹${totalSaved}`, color: '#10B981' },
                            { label: 'Orders Placed', val: `${orderCount}` },
                            { label: 'Avg Saving/Order', val: `₹${orderCount > 0 ? Math.round(totalSaved / orderCount) : 0}` },
                            { label: 'Current Location', val: selectedPincode.city },
                          ].map((row, i) => (
                            <View key={i} style={styles.savingsRow}>
                              <Text style={styles.savingsRowLabel}>{row.label}</Text>
                              <Text style={[styles.savingsRowValue, row.color ? { color: row.color } : {}]}>{row.val}</Text>
                            </View>
                          ))}
                          <View style={styles.savingsRow}>
                            <Text style={styles.savingsRowLabel}>Live Data</Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981', marginRight: 4 }} />
                              <Text style={[styles.savingsRowValue, { color: '#10B981' }]}>Connected</Text>
                            </View>
                          </View>
                        </View>
                      </View>

                      {/* Achievements Grid */}
                      <View style={styles.profileSection}>
                        <View style={styles.profileSectionHeader}>
                          <Award size={14} color="#F59E0B" />
                          <Text style={styles.profileSectionTitle}> Badges & Achievements</Text>
                          <Text style={styles.profileSectionCount}>
                            {achievements.filter(a => a.unlocked).length} / {achievements.length} unlocked
                          </Text>
                        </View>
                        <View style={styles.achievementGrid}>
                          {achievements.map((ach) => (
                            <View
                              key={ach.id}
                              style={[styles.achievementCard, !ach.unlocked && styles.achievementCardLocked]}
                            >
                              <Text style={[styles.achievementIcon, !ach.unlocked && { opacity: 0.3 }]}>
                                {ach.unlocked ? ach.icon : '🔒'}
                              </Text>
                              <Text
                                style={[
                                  styles.achievementLabel,
                                  !ach.unlocked && { color: '#64748B' }
                                ]}
                                numberOfLines={1}
                              >
                                {ach.label}
                              </Text>
                              <Text style={styles.achievementDesc} numberOfLines={2}>
                                {ach.desc}
                              </Text>
                              {ach.unlocked && <View style={styles.achievementUnlockedDot} />}
                            </View>
                          ))}
                        </View>
                      </View>
                    </>
                  )}

                  {/* ══ TAB: ANALYTICS ══ */}
                  {profileTab === 'analytics' && (
                    <>
                      {/* Weekly Savings Chart */}
                      <View style={styles.profileSection}>
                        <View style={styles.profileSectionHeader}>
                          <BarChart2 size={14} color="#38BDF8" />
                          <Text style={styles.profileSectionTitle}> Weekly Savings Trend</Text>
                          <Text style={styles.profileSectionCount}>Last 7 days</Text>
                        </View>
                        <View style={styles.analyticsCard}>
                          <View style={styles.analyticsBarRow}>
                            {weeklySavings.map((val, i) => {
                              const maxVal = Math.max(...weeklySavings);
                              const pct = maxVal > 0 ? val / maxVal : 0;
                              const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
                              const isToday = i === 6;
                              return (
                                <View key={i} style={styles.analyticsBarCol}>
                                  <Text style={[styles.analyticsBarVal, isToday && { color: '#38BDF8' }]}>₹{val}</Text>
                                  <View style={styles.analyticsBarTrack}>
                                    <View style={[styles.analyticsBarFill, { height: Math.max(pct * 48, 4), backgroundColor: isToday ? '#38BDF8' : '#1D4ED8' }]} />
                                  </View>
                                  <Text style={[styles.analyticsBarDay, isToday && { color: '#38BDF8', fontWeight: '700' }]}>{days[i]}</Text>
                                </View>
                              );
                            })}
                          </View>
                          <View style={styles.analyticsFooter}>
                            <TrendingDown size={11} color="#10B981" />
                            <Text style={styles.analyticsFooterText}> ₹{weeklySavings.reduce((a, b) => a + b, 0)} saved this week vs avg price</Text>
                          </View>
                        </View>
                      </View>

                      {/* ── Savings Goal Tracker ── */}
                      <View style={styles.profileSection}>
                        <View style={styles.profileSectionHeader}>
                          <Target size={14} color='#F59E0B' />
                          <Text style={styles.profileSectionTitle}> Weekly Savings Goal</Text>
                          {goalSet && <Text style={[styles.profileSectionCount, { color: '#10B981' }]}>Set ✓</Text>}
                        </View>
                        <View style={styles.goalCard}>
                          <View style={styles.goalTopRow}>
                            <TouchableOpacity style={styles.goalBtn} onPress={() => adjustGoal(-50)} activeOpacity={0.7}>
                              <Text style={styles.goalBtnText}>－</Text>
                            </TouchableOpacity>
                            <Animated.View style={{ transform: [{ scale: goalPulse }] }}>
                              <Text style={styles.goalAmount}>₹{savingsGoal}</Text>
                              <Text style={styles.goalAmountLabel}>per week</Text>
                            </Animated.View>
                            <TouchableOpacity style={styles.goalBtn} onPress={() => adjustGoal(50)} activeOpacity={0.7}>
                              <Text style={styles.goalBtnText}>＋</Text>
                            </TouchableOpacity>
                          </View>
                          {/* Progress vs goal */}
                          <View style={styles.goalProgressTrack}>
                            <View
                              style={[
                                styles.goalProgressFill,
                                { width: `${Math.min(100, (weeklySavings.reduce((a, b) => a + b, 0) / savingsGoal) * 100)}%` as any }
                              ]}
                            />
                          </View>
                          <Text style={styles.goalProgressLabel}>
                            ₹{weeklySavings.reduce((a, b) => a + b, 0)} of ₹{savingsGoal} saved this week
                          </Text>
                        </View>
                      </View>

                      {/* Store-Wise Savings breakdown */}
                      <View style={styles.profileSection}>
                        <View style={styles.profileSectionHeader}>
                          <ShoppingCart size={14} color="#10B981" />
                          <Text style={styles.profileSectionTitle}> Store-Wise Savings Breakdown</Text>
                        </View>
                        <View style={styles.savingsCard}>
                          {[
                            { label: 'Blinkit', color: '#F4C430', pct: 0.31 },
                            { label: 'BigBasket Now', color: '#84C225', pct: 0.29 },
                            { label: 'Instamart', color: '#FF4500', pct: 0.22 },
                            { label: 'Zepto', color: '#7F00FF', pct: 0.18 }
                          ].map((store, i) => {
                            const calculatedSaved = Math.round(totalSaved * store.pct);
                            return (
                              <View key={i} style={[styles.savingsRow, { paddingVertical: 14 }]}>
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: store.color, marginRight: 8 }} />
                                  <Text style={styles.savingsRowLabel}>{store.label}</Text>
                                </View>
                                <Text style={[styles.savingsRowValue, { color: '#ffffff', fontWeight: '700' }]}>
                                  ₹{calculatedSaved} <Text style={{ fontSize: 10, color: '#64748B', fontWeight: '400' }}>({Math.round(store.pct * 100)}%)</Text>
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    </>
                  )}

                  {/* ══ TAB: WISHLIST ══ */}
                  {profileTab === 'wishlist' && (
                    <View style={styles.profileSection}>
                      <View style={styles.profileSectionHeader}>
                        <Heart size={14} color="#F43F5E" />
                        <Text style={styles.profileSectionTitle}> My Wishlist</Text>
                        <Text style={styles.profileSectionCount}>{wishlist.size} items</Text>
                      </View>
                      {wishlist.size === 0 ? (
                        <View style={styles.emptyWishlistCard}>
                          <Heart size={32} color="rgba(244,63,94,0.15)" style={{ marginBottom: 12 }} />
                          <Text style={styles.emptyWishlistTitle}>Your Wishlist is Empty</Text>
                          <Text style={styles.emptyWishlistSub}>Save products you want to track or purchase frequently.</Text>
                          <TouchableOpacity
                            style={styles.emptyWishlistBtn}
                            onPress={() => setIsProfileVisible(false)}
                            activeOpacity={0.7}
                          >
                            <Text style={styles.emptyWishlistBtnText}>Browse Products</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <View style={{ gap: 10 }}>
                          {allProducts.filter(p => wishlist.has(p.id)).map(p => {
                            const best = getBestDeal(p);
                            const countInCart = getCartCount(p.id);
                            return (
                              <TouchableOpacity
                                key={p.id}
                                style={styles.wishListItemCard}
                                onPress={() => { setIsProfileVisible(false); setSelectedProduct(p); }}
                                activeOpacity={0.8}
                              >
                                <Image source={{ uri: p.image }} style={styles.wishListItemImg} />
                                <View style={{ flex: 1, marginRight: 8 }}>
                                  <Text style={styles.wishListItemBrand}>{p.brand}</Text>
                                  <Text style={styles.wishListItemName} numberOfLines={1}>{p.name}</Text>
                                  <Text style={styles.wishListItemQty}>{p.quantity}</Text>
                                  <Text style={[styles.wishListItemPrice, { color: best.color }]}>
                                    Cheapest: ₹{best.price} <Text style={{ fontSize: 9, color: '#64748B' }}>on {best.storeName}</Text>
                                  </Text>
                                </View>
                                <View style={styles.wishListItemActions}>
                                  <TouchableOpacity
                                    style={[
                                      styles.wishListItemCartBtn,
                                      countInCart > 0 && { backgroundColor: 'rgba(16,185,129,0.06)', borderColor: 'rgba(16,185,129,0.2)' }
                                    ]}
                                    onPress={(e) => {
                                      e.stopPropagation();
                                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                                      addToCart(p);
                                    }}
                                    activeOpacity={0.75}
                                  >
                                    {countInCart > 0 ? (
                                      <Text style={[styles.wishListItemCartBtnText, { color: '#10B981' }]}>Added ({countInCart})</Text>
                                    ) : (
                                      <Text style={styles.wishListItemCartBtnText}>Add to Cart</Text>
                                    )}
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={styles.wishListItemRemoveBtn}
                                    onPress={(e) => {
                                      e.stopPropagation();
                                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                      toggleWishlist(p.id);
                                    }}
                                    activeOpacity={0.7}
                                  >
                                    <Trash2 size={13} color="#EF4444" />
                                  </TouchableOpacity>
                                </View>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  )}

                  {/* ══ TAB: ACTIVITY ══ */}
                  {profileTab === 'activity' && (
                    <View style={styles.profileSection}>
                      <View style={styles.profileSectionHeader}>
                        <History size={14} color="#A78BFA" />
                        <Text style={styles.profileSectionTitle}> Order History</Text>
                        <Text style={styles.profileSectionCount}>{mockOrders.length} orders</Text>
                      </View>
                      {mockOrders.length === 0 ? (
                        <View style={styles.emptyOrdersBox}>
                          <ShoppingCart size={28} color="#1E293B" />
                          <Text style={styles.emptyOrdersText}>No orders yet</Text>
                          <Text style={styles.emptyOrdersSub}>Place your first order to see history here</Text>
                        </View>
                      ) : (
                        mockOrders.map((order) => {
                          const isExpanded = expandedOrder === order.id;
                          return (
                            <TouchableOpacity
                              key={order.id}
                              style={[styles.orderCard, isExpanded && styles.orderCardExpanded]}
                              onPress={() => { Haptics.selectionAsync(); setExpandedOrder(isExpanded ? null : order.id); }}
                              activeOpacity={0.8}
                            >
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                <View style={styles.orderCardLeft}>
                                  <Text style={styles.orderCardId}>{order.id}</Text>
                                  <Text style={styles.orderCardMeta}>{order.items} items · {order.store}</Text>
                                  <Text style={styles.orderCardDate}>{order.date}</Text>
                                </View>
                                <View style={styles.orderCardRight}>
                                  <Text style={styles.orderCardTotal}>₹{order.total}</Text>
                                  <View style={styles.orderSavedBadge}>
                                    <Text style={styles.orderSavedText}>saved ₹{order.saved}</Text>
                                  </View>
                                  <Text style={{ color: '#64748B', fontSize: 10, marginTop: 6 }}>{isExpanded ? '▲ less' : '▼ details'}</Text>
                                </View>
                              </View>
                              {isExpanded && (
                                <View style={styles.orderExpandedSection}>
                                  <View style={styles.orderExpandedDivider} />
                                  {['Tomatoes 1kg', 'Amul Butter 500g', 'Basmati Rice 2kg'].slice(0, order.items).map((name, idx) => (
                                    <View key={idx} style={styles.orderExpandedItem}>
                                      <Text style={styles.orderExpandedDot}>•</Text>
                                      <Text style={styles.orderExpandedItemName}>{name}</Text>
                                      <Text style={styles.orderExpandedItemPrice}>₹{35 + idx * 22}</Text>
                                    </View>
                                  ))}
                                  <View style={[styles.orderExpandedItem, { marginTop: 6 }]}>
                                    <Text style={[styles.orderExpandedItemName, { color: '#A78BFA', fontWeight: '700' }]}>🏪 {order.store}</Text>
                                    <Text style={[styles.orderExpandedItemPrice, { color: '#10B981' }]}>₹{order.total} total</Text>
                                  </View>
                                </View>
                              )}
                            </TouchableOpacity>
                          );
                        })
                      )}
                    </View>
                  )}

                  {/* ══ TAB: SETTINGS ══ */}
                  {profileTab === 'settings' && (
                    <View style={styles.profileSection}>
                      <View style={styles.profileSectionHeader}>
                        <Settings size={14} color="#94A3B8" />
                        <Text style={styles.profileSectionTitle}> Preferences</Text>
                      </View>
                      <View style={styles.prefCard}>
                        {[
                          { icon: <Bell size={14} color="#38BDF8" />, bg: 'rgba(56,189,248,0.1)', label: 'Price Drop Alerts', sub: 'Notify when wishlist items drop', val: prefPriceAlerts, set: setPrefPriceAlerts, track: 'rgba(56,189,248,0.4)', thumb: '#38BDF8' },
                          { icon: <Flame size={14} color="#F59E0B" />, bg: 'rgba(245,158,11,0.1)', label: 'Flash Deal Alerts', sub: 'Never miss a limited-time deal', val: prefFlashAlerts, set: setPrefFlashAlerts, track: 'rgba(245,158,11,0.4)', thumb: '#F59E0B' },
                          { icon: <Sparkles size={14} color="#A78BFA" />, bg: 'rgba(167,139,250,0.1)', label: 'Default Split Cart', sub: 'Always optimize across stores', val: prefSplitCart, set: setPrefSplitCart, track: 'rgba(167,139,250,0.4)', thumb: '#A78BFA' },
                        ].map((pref, i, arr) => (
                          <View key={i}>
                            <View style={styles.prefRow}>
                              <View style={styles.prefRowLeft}>
                                <View style={[styles.prefIcon, { backgroundColor: pref.bg }]}>{pref.icon}</View>
                                <View>
                                  <Text style={styles.prefLabel}>{pref.label}</Text>
                                  <Text style={styles.prefSub}>{pref.sub}</Text>
                                </View>
                              </View>
                              <Switch
                                value={pref.val}
                                onValueChange={(v) => {
                                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                                  pref.set(v);
                                  // Removed Alert.alert — the switch visual state is sufficient feedback
                                }}
                                trackColor={{ false: '#1E293B', true: pref.track }}
                                thumbColor={pref.val ? pref.thumb : '#374151'}
                              />
                            </View>
                            {i < arr.length - 1 && <View style={styles.prefDivider} />}
                          </View>
                        ))}
                        <View style={styles.prefDivider} />
                        <TouchableOpacity
                          style={styles.prefRow}
                          activeOpacity={0.7}
                          onPress={() => openSavedAddressesModal('profile')}
                        >
                          <View style={styles.prefRowLeft}>
                            <View style={[styles.prefIcon, { backgroundColor: 'rgba(16,185,129,0.1)' }]}>
                              <MapPin size={14} color="#10B981" />
                            </View>
                            <View style={{ flex: 1, marginRight: 8 }}>
                              <Text style={styles.prefLabel}>Saved Addresses</Text>
                              <Text style={styles.prefSub} numberOfLines={1} ellipsizeMode="tail">
                                {activeAddress
                                  ? `${activeAddress.label}: ${activeAddress.addressLine}`
                                  : `${selectedPincode.city} · ${selectedPincode.code}`}
                              </Text>
                            </View>
                          </View>
                          <ChevronRight size={14} color="#374151" />
                        </TouchableOpacity>
                      </View>

                      {/* Sign out */}
                      <TouchableOpacity
                        style={[styles.signOutBtn, { marginHorizontal: 0, marginTop: 20 }]}
                        onPress={() => {
                          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                          Alert.alert(
                            'Sign Out',
                            `Sign out from ${currentUser?.email ?? 'your account'}?`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Sign Out',
                                style: 'destructive',
                                onPress: async () => {
                                  // Sign out from Supabase
                                  await supabase.auth.signOut();

                                  // Reset all user-specific state
                                  setIsProfileVisible(false);
                                  setCart([]);
                                  setWishlist(new Set());
                                  setTotalSaved(0);
                                  setOrderCount(0);
                                  setProfileName('Guest');
                                  setCurrentUser(null);
                                  setIsLoggedIn(false);
                                },
                              },
                            ]
                          );
                        }}
                        activeOpacity={0.8}
                      >
                        <LogOut size={15} color="#EF4444" />
                        <Text style={styles.signOutText}> Sign Out</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  <View style={{ height: 48 }} />
                </ScrollView>

                {/* ══ AVATAR PICKER OVERLAY ══ */}
                {showAvatarPicker && (
                  <View style={styles.avatarPickerOverlay}>
                    <View style={styles.avatarPickerSheet}>
                      <Text style={styles.avatarPickerTitle}>Choose Your Avatar</Text>
                      <View style={styles.avatarPickerGrid}>
                        {[
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_1.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_2.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_3.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_4.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_5.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_6.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_7.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_8.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_9.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_10.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_11.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_12.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_13.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_14.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_15.png',
                          'https://cdn.jsdelivr.net/gh/alohe/memojis/png/memo_16.png'
                        ].map((imgUrl) => (
                          <TouchableOpacity
                            key={imgUrl}
                            style={[styles.avatarPickerEmoji, { overflow: 'hidden' }, selectedAvatar === imgUrl && styles.avatarPickerEmojiActive]}
                            onPress={() => { setSelectedAvatar(imgUrl); setShowAvatarPicker(false); }}
                            activeOpacity={0.75}
                          >
                            <Image source={{ uri: imgUrl }} style={{ width: 58, height: 58 }} />
                          </TouchableOpacity>
                        ))}
                      </View>
                      <TouchableOpacity
                        style={styles.avatarPickerClose}
                        onPress={() => setShowAvatarPicker(false)}
                      >
                        <Text style={styles.avatarPickerCloseText}>Cancel</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {/* ══ ACHIEVEMENT TOAST ══ */}
                {achievementToast && (
                  <Animated.View
                    style={[
                      styles.achievementToast,
                      { opacity: achievementToastAnim, transform: [{ translateY: achievementToastSlide }] }
                    ]}
                    pointerEvents="none"
                  >
                    <Text style={styles.achievementToastIcon}>{achievementToast.icon}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.achievementToastLabel}>
                        {achievementToast.unlocked ? '🏅 ' + achievementToast.label : '🔒 Locked'}
                      </Text>
                      <Text style={styles.achievementToastDesc}>{achievementToast.desc}</Text>
                    </View>
                    {achievementToast.unlocked && (
                      <View style={styles.achievementToastBadge}>
                        <Text style={styles.achievementToastBadgeText}>✓ Earned</Text>
                      </View>
                    )}
                  </Animated.View>
                )}
              </Animated.View>
            </Animated.View>
          </Modal>

          {/* ═══════════════════════════════════════════ */}
          {/* ─── WELCOME TOAST ─── */}
          {welcomeToast && (
            <Animated.View
              style={[
                styles.welcomeToast,
                { opacity: welcomeToastAnim, transform: [{ translateY: welcomeToastSlide }] },
              ]}
              pointerEvents="none"
            >
              <Text style={styles.welcomeToastText}>{welcomeToast}</Text>
            </Animated.View>
          )}

          {/* ─── AUTH MODAL (soft gate) ─── */}
          <Modal
            visible={showAuthModal}
            animationType="slide"
            transparent
            onRequestClose={() => setShowAuthModal(false)}
          >
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
              {/* Tap backdrop to dismiss */}
              <TouchableOpacity
                style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                onPress={() => setShowAuthModal(false)}
                activeOpacity={1}
              />
              <View style={{ backgroundColor: '#020510', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: 32, overflow: 'hidden' }}>
                {/* Handle */}
                <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: '#1E293B', alignSelf: 'center', marginTop: 12, marginBottom: 8 }} />
                {/* Close button */}
                <TouchableOpacity
                  onPress={() => setShowAuthModal(false)}
                  style={{ position: 'absolute', top: 16, right: 16, zIndex: 10 }}
                  activeOpacity={0.7}
                >
                  <X size={20} color="#4B5563" />
                </TouchableOpacity>
                {/* Promo banner */}
                <View style={{ marginHorizontal: 24, marginTop: 8, marginBottom: 16, backgroundColor: 'rgba(56,189,248,0.08)', borderRadius: 14, borderWidth: 1, borderColor: 'rgba(56,189,248,0.2)', padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Text style={{ fontSize: 22 }}>🛒</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#38BDF8', fontWeight: '800', fontSize: 13 }}>Sign in to place your order</Text>
                    <Text style={{ color: '#4B5563', fontSize: 11, marginTop: 2 }}>Browse freely — sign in only when you're ready to buy.</Text>
                  </View>
                </View>
                {/* Reuse the LoginScreen component in compact mode */}
                <LoginScreen
                  onLogin={() => setShowAuthModal(false)}
                  compact
                />
              </View>
            </View>
          </Modal>

          {/* ═══════════════════════════════════════════ */}
          {/* ─── SAVED ADDRESSES MODAL ─── */}
          <Modal
            visible={isSavedAddressesModalVisible}
            animationType="slide"
            transparent
            onRequestClose={handleCloseSavedAddresses}
          >
            <View style={styles.overlay}>
              <TouchableOpacity style={{ flex: 1 }} onPress={handleCloseSavedAddresses} />
              <View style={[styles.sheet, { maxHeight: SCREEN_HEIGHT * 0.85 }]}>
                <View style={styles.sheetHandle} />
                <Text style={styles.sheetTitle}>📍 Choose Delivery Location</Text>
                <Text style={styles.sheetSub}>Prices and store offers depend on your area</Text>

                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
                  {/* Section 1: Saved Addresses */}
                  <Text style={styles.modalSectionLabel}>SAVED ADDRESSES</Text>

                  {!Array.isArray(savedAddresses) || savedAddresses.length === 0 ? (
                    <View style={{ paddingVertical: 12, alignItems: 'center' }}>
                      <Text style={{ color: '#6B7280', fontSize: 13, fontStyle: 'italic' }}>No saved addresses yet</Text>
                    </View>
                  ) : (
                    savedAddresses.map((addr) => {
                      const isActive = activeAddressId === addr.id;

                      // Icon based on label
                      let IconComponent = MapPin;
                      if (addr.label === 'Home') IconComponent = Home;
                      else if (addr.label === 'Work') IconComponent = Briefcase;

                      return (
                        <TouchableOpacity
                          key={addr.id}
                          style={[styles.addressCard, isActive && styles.addressCardActive]}
                          onPress={() => handleSelectAddress(addr)}
                          activeOpacity={0.8}
                        >
                          <View style={[styles.addressCardIconContainer, isActive && styles.addressCardIconContainerActive]}>
                            <IconComponent size={14} color={isActive ? '#10B981' : '#38BDF8'} />
                          </View>
                          <View style={{ flex: 1, marginLeft: 12 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={[styles.addressCardLabel, isActive && { color: '#10B981' }]}>{addr.label}</Text>
                              {isActive && (
                                <View style={styles.activeBadgeContainer}>
                                  <Text style={styles.activeLabelBadge}>ACTIVE</Text>
                                </View>
                              )}
                            </View>
                            <Text style={styles.addressCardLine} numberOfLines={2}>{addr.addressLine}</Text>
                            <Text style={styles.addressCardCity}>{addr.city} · {addr.pincode}</Text>
                          </View>

                          {/* Action buttons */}
                          <View style={styles.addressCardActions}>
                            <TouchableOpacity
                              style={styles.addressCardActionBtn}
                              onPress={() => openAddressForm(addr)}
                            >
                              <Edit size={12} color="#94A3B8" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.addressCardActionBtn}
                              onPress={() => handleDeleteAddress(addr.id)}
                            >
                              <Trash2 size={12} color="#EF4444" />
                            </TouchableOpacity>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}

                  <TouchableOpacity
                    style={styles.addAddressBtn}
                    onPress={() => openAddressForm(null)}
                    activeOpacity={0.8}
                  >
                    <Plus size={14} color="#38BDF8" style={{ marginRight: 6 }} />
                    <Text style={styles.addAddressBtnText}>Add New Address</Text>
                  </TouchableOpacity>

                  {/* Section 2: General Region Selector */}
                  <View style={styles.pinDivider}>
                    <View style={styles.pinDividerLine} />
                    <Text style={styles.pinDividerText}>OR CHOOSE REGION</Text>
                    <View style={styles.pinDividerLine} />
                  </View>

                  {/* Use My Location GPS button */}
                  <TouchableOpacity
                    style={[styles.useLocationBtn, locState.status === 'loading' && { opacity: 0.6 }, { marginHorizontal: 0, marginBottom: 12 }]}
                    onPress={async () => {
                      const resolved = await requestLocation();
                      if (resolved) {
                        setSelectedPincode(resolved);
                        setActiveAddressId(null);
                        await AsyncStorage.removeItem('@active_address_id');
                        setIsSavedAddressesModalVisible(false);
                      }
                    }}
                    activeOpacity={0.8}
                    disabled={locState.status === 'loading'}
                  >
                    <MapPin size={15} color="#38BDF8" />
                    <Text style={styles.useLocationBtnText}>
                      {locState.status === 'loading' ? '  Detecting location…' : '  Use Current GPS Location'}
                    </Text>
                    {locState.status === 'resolved' && !activeAddressId && (
                      <View style={styles.locSuccessDot} />
                    )}
                  </TouchableOpacity>

                  {/* GPS error state */}
                  {(locState.status === 'denied' || locState.status === 'error') && (
                    <Text style={styles.locErrorText}>
                      {locState.status === 'denied'
                        ? '⚠️ Location permission denied. Enable it in Settings.'
                        : `⚠️ ${locState.status === 'error' ? locState.message : ''}`}
                    </Text>
                  )}

                  {/* List of general regions */}
                  {PINCODES.map((pin) => {
                    const isRegionActive = !activeAddressId && selectedPincode.code === pin.code;
                    return (
                      <TouchableOpacity
                        key={pin.code}
                        style={[styles.pinOption, isRegionActive && styles.pinOptionActive]}
                        onPress={async () => {
                          setSelectedPincode(pin);
                          setActiveAddressId(null);
                          await AsyncStorage.removeItem('@active_address_id');
                          setIsSavedAddressesModalVisible(false);
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.pinCode}>{pin.code}</Text>
                          <Text style={styles.pinCity}>{pin.city}</Text>
                        </View>
                        {isRegionActive && <Check size={18} color="#10B981" />}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            </View>
          </Modal>

          {/* ─── ADD/EDIT ADDRESS FORM MODAL ─── */}
          <AddressFormModal
            visible={isAddressFormVisible}
            editingAddress={editingAddress}
            onClose={closeAddressForm}
            onSave={handleSaveAddress}
          />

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
                    <Text style={{ fontSize: 10, color: '#64748B', marginTop: -4, marginBottom: 12, paddingHorizontal: 16 }}>
                      Tap any store below to override automatic cheapest optimization
                    </Text>
                    {Object.entries(selectedProduct.stores)
                      .sort(([, a], [, b]) => a.price - b.price)
                      .map(([storeId, d], idx) => {
                        const store = STORES[storeId];
                        const discount = Math.round(((d.originalPrice - d.price) / d.originalPrice) * 100);
                        const isBest = idx === 0 && d.inStock;
                        const preferredStoreId = preferredStoreMap[selectedProduct.id];
                        const isSelected = preferredStoreId === storeId || (!preferredStoreId && isBest);
                        const isLockedOverride = preferredStoreId === storeId;

                        return (
                          <TouchableOpacity
                            key={storeId}
                            style={[
                              styles.storeRow,
                              isBest && styles.storeRowBest,
                              isSelected && { borderColor: store.color + '40', backgroundColor: store.color + '05' }
                            ]}
                            onPress={() => togglePreferredStore(selectedProduct.id, storeId)}
                            activeOpacity={0.8}
                          >
                            {/* Radio indicator */}
                            <View style={[
                              styles.storeRadioCircle,
                              isSelected && { borderColor: store.color }
                            ]}>
                              {isSelected && (
                                <View style={[
                                  styles.storeRadioDot,
                                  { backgroundColor: store.color },
                                  isLockedOverride && { borderRadius: 2 } // square dot if manually locked
                                ]} />
                              )}
                            </View>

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
                                {isLockedOverride && (
                                  <View style={[styles.bestTag, { backgroundColor: 'rgba(16,185,129,0.1)', borderColor: 'rgba(16,185,129,0.3)' }]}>
                                    <Check size={8} color="#10B981" />
                                    <Text style={[styles.bestTagText, { color: '#10B981' }]}> SELECTED</Text>
                                  </View>
                                )}
                              </View>
                              <Text style={styles.storeDelivery}>⚡ {d.deliveryTime}</Text>
                            </View>
                            {d.inStock ? (
                              <View style={{ alignItems: 'flex-end' }}>
                                <Text style={[styles.storePrice, isSelected && { color: store.color }]}>₹{d.price}</Text>
                                <Text style={styles.storeOrigPrice}>₹{d.originalPrice}</Text>
                                <View style={[styles.discBadge, { backgroundColor: store.color + '33' }]}>
                                  <Text style={[styles.discText, { color: store.color }]}>{discount}% OFF</Text>
                                </View>
                              </View>
                            ) : (
                              <Text style={styles.outStock}>Out of stock</Text>
                            )}
                          </TouchableOpacity>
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
                        const preferredStoreId = preferredStoreMap[selectedProduct.id];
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
                        const targetStoreId = (preferredStoreId && selectedProduct.stores[preferredStoreId as keyof typeof selectedProduct.stores])
                          ? preferredStoreId
                          : bestStore;
                        const store = STORES[targetStoreId as keyof typeof STORES];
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
                    {[...singleStoreResults].sort((a, b) => a.grandTotal - b.grandTotal).map((res, rank) => {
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

              {/* Deliver to address bar */}
              <View style={styles.cartDeliveryBar}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 12 }}>
                  <MapPin size={14} color="#10B981" />
                  <View style={{ marginLeft: 8, flex: 1 }}>
                    <Text style={styles.cartDeliveryLabel} numberOfLines={1}>
                      {activeAddress ? `Deliver to ${activeAddress.label}` : 'Deliver to Region'}
                    </Text>
                    <Text style={styles.cartDeliveryValue} numberOfLines={1} ellipsizeMode="tail">
                      {activeAddress ? activeAddress.addressLine : `${selectedPincode.city} · ${selectedPincode.code}`}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.cartDeliveryChangeBtn}
                  onPress={() => openSavedAddressesModal('cart')}
                >
                  <Text style={styles.cartDeliveryChangeText}>Change</Text>
                </TouchableOpacity>
              </View>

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

          {/* ─── CART-ADD TOAST ─── */}
          {cartToast && (
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                bottom: 130,
                alignSelf: 'center',
                backgroundColor: '#10B981',
                borderRadius: 24,
                paddingVertical: 10,
                paddingHorizontal: 20,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                shadowColor: '#10B981',
                shadowOpacity: 0.4,
                shadowRadius: 12,
                elevation: 10,
                opacity: cartToastAnim,
                transform: [
                  { scale: cartToastAnim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) },
                  { translateY: cartToastAnim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
                ],
              }}
            >
              <Check size={15} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }} numberOfLines={1}>
                Added to cart!
              </Text>
            </Animated.View>
          )}

        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

// ═══════════════════ STYLES ═══════════════════
// Profile avatar button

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
  listContent: { paddingHorizontal: 12, paddingBottom: 130 },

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

  // ─── Profile sheet ───────────────────────────────────────────────
  profileSheet: {
    backgroundColor: '#0D1424',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: SCREEN_HEIGHT * 0.92,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.1)',
    overflow: 'hidden',
  },

  // Hero gradient header
  profileHeroGradient: {
    backgroundColor: '#0A1628',
    paddingTop: 12,
    paddingBottom: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(56,189,248,0.08)',
    position: 'relative',
    overflow: 'hidden',
  },
  profileDecorCircle1: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(56,189,248,0.06)',
    top: -60,
    right: -60,
  },
  profileDecorCircle2: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(167,139,250,0.05)',
    bottom: -30,
    left: -20,
  },

  // Avatar
  profileAvatarRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(56,189,248,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(56,189,248,0.35)',
    marginBottom: 14,
    position: 'relative',
  },
  profileAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(56,189,248,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileAvatarBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#0D1424',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#1E293B',
  },
  profileAvatarBadgeText: { fontSize: 13 },
  profileAvatarBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(56,189,248,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.2)',
  },
  signInHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(56,189,248,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.35)',
  },
  signInHeaderText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#38BDF8',
    letterSpacing: 0.2,
  },
  profileAvatarInitials: {
    fontSize: 12,
    fontWeight: '800',
    color: '#38BDF8',
    letterSpacing: 0.5,
  },
  welcomeToast: {
    position: 'absolute',
    top: 56,
    alignSelf: 'center',
    zIndex: 9999,
    backgroundColor: '#0D2137',
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.35)',
    shadowColor: '#38BDF8',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 10,
  },
  welcomeToastText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  profileName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  profileTierBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 4,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    marginBottom: 8,
  },
  profileTierText: { fontSize: 12, fontWeight: '700' },
  profileLocation: { fontSize: 12, color: '#64748B', marginBottom: 16 },

  // Tier progress
  tierProgressContainer: { width: '80%', alignItems: 'center' },
  tierProgressTrack: {
    width: '100%',
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 6,
  },
  tierProgressFill: { height: '100%', borderRadius: 3 },
  tierProgressText: { fontSize: 10, color: '#64748B', fontWeight: '600' },

  // Stats row
  profileStatsRow: {
    flexDirection: 'row',
    backgroundColor: '#111827',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  profileStatCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 18,
  },
  profileStatCardMid: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1E293B',
  },
  profileStatValue: { fontSize: 20, fontWeight: '800', color: '#ffffff' },
  profileStatLabel: { fontSize: 10, color: '#4B5563', marginTop: 2, fontWeight: '600' },

  // Sections
  profileSection: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 },
  profileSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  profileSectionTitle: { fontSize: 13, fontWeight: '700', color: '#94A3B8', flex: 1 },
  profileSectionCount: { fontSize: 11, color: '#4B5563', fontWeight: '600' },

  // Quick actions
  quickActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#0B1222',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  quickActionChip: {
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.03)',
    gap: 4,
  },
  quickActionLabel: { fontSize: 10, fontWeight: '700', marginTop: 2 },

  // Savings goal card
  goalCard: {
    backgroundColor: 'rgba(245,158,11,0.05)',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.2)',
  },
  goalTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  goalBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(245,158,11,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  goalBtnText: { fontSize: 20, color: '#F59E0B', fontWeight: '700', lineHeight: 24 },
  goalAmount: { fontSize: 28, fontWeight: '800', color: '#F59E0B', textAlign: 'center' },
  goalAmountLabel: { fontSize: 11, color: '#94A3B8', textAlign: 'center', marginTop: 2 },
  goalProgressTrack: {
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 8,
  },
  goalProgressFill: {
    height: '100%',
    backgroundColor: '#F59E0B',
    borderRadius: 3,
  },
  goalProgressLabel: { fontSize: 11, color: '#94A3B8', textAlign: 'center', fontWeight: '600' },

  // Weekly Analytics bar chart
  analyticsCard: {
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  analyticsBarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    height: 72,
    marginBottom: 8,
  },
  analyticsBarCol: { alignItems: 'center', flex: 1 },
  analyticsBarVal: { fontSize: 8, color: '#4B5563', marginBottom: 4, fontWeight: '600' },
  analyticsBarTrack: {
    width: '70%',
    height: 56,
    justifyContent: 'flex-end',
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.03)',
    overflow: 'hidden',
  },
  analyticsBarFill: { width: '100%', borderRadius: 4 },
  analyticsBarDay: { fontSize: 9, color: '#4B5563', marginTop: 5 },
  analyticsFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
    paddingTop: 10,
    marginTop: 4,
  },
  analyticsFooterText: { fontSize: 11, color: '#10B981', fontWeight: '600' },

  // Achievements grid
  achievementGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  achievementCard: {
    width: (SCREEN_WIDTH - 60) / 3,
    backgroundColor: 'rgba(245,158,11,0.05)',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.15)',
    position: 'relative',
  },
  achievementCardLocked: {
    backgroundColor: 'rgba(255,255,255,0.01)',
    borderColor: 'rgba(255,255,255,0.04)',
  },
  achievementIcon: { fontSize: 22, marginBottom: 6 },
  achievementLabel: { fontSize: 10, fontWeight: '700', color: '#F59E0B', textAlign: 'center', marginBottom: 3 },
  achievementDesc: { fontSize: 8, color: '#6B7280', textAlign: 'center', lineHeight: 11 },
  achievementUnlockedDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },

  // Wishlist cards
  profileWishCard: {
    width: 90,
    marginRight: 10,
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
  },
  profileWishImg: { width: 60, height: 60, borderRadius: 8, backgroundColor: '#1E293B', marginBottom: 6 },
  profileWishName: { fontSize: 9, color: '#94A3B8', fontWeight: '500', textAlign: 'center', marginBottom: 3 },
  profileWishPrice: { fontSize: 12, fontWeight: '800' },

  // Order history
  emptyOrdersBox: {
    backgroundColor: 'rgba(255,255,255,0.01)',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.04)',
  },
  emptyOrdersText: { fontSize: 14, fontWeight: '700', color: '#374151', marginTop: 10 },
  emptyOrdersSub: { fontSize: 11, color: '#1F2937', marginTop: 4, textAlign: 'center' },
  orderCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(167,139,250,0.1)',
  },
  orderCardLeft: {},
  orderCardId: { fontSize: 13, fontWeight: '700', color: '#ffffff', marginBottom: 3 },
  orderCardMeta: { fontSize: 11, color: '#64748B' },
  orderCardDate: { fontSize: 10, color: '#374151', marginTop: 2 },
  orderCardRight: { alignItems: 'flex-end' },
  orderCardTotal: { fontSize: 16, fontWeight: '800', color: '#ffffff', marginBottom: 4 },
  orderSavedBadge: {
    backgroundColor: 'rgba(16,185,129,0.1)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.2)',
  },
  orderSavedText: { fontSize: 10, color: '#10B981', fontWeight: '700' },

  // Savings card
  savingsCard: {
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    overflow: 'hidden',
  },
  savingsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.04)',
  },
  savingsRowLabel: { fontSize: 13, color: '#64748B' },
  savingsRowValue: { fontSize: 13, fontWeight: '700', color: '#ffffff' },

  // Preferences card with toggles
  prefCard: {
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    overflow: 'hidden',
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  prefRowLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  prefIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  prefLabel: { fontSize: 13, fontWeight: '600', color: '#ffffff' },
  prefSub: { fontSize: 11, color: '#4B5563', marginTop: 1 },
  prefDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.04)', marginHorizontal: 14 },

  // Sign out
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 20,
    marginTop: 20,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(239,68,68,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.15)',
  },
  signOutText: { color: '#EF4444', fontWeight: '700', fontSize: 14 },

  // ─── Profile Tab Bar ────────────────────────────────────────────
  profileTabBar: {
    flexDirection: 'row',
    backgroundColor: '#111827',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  profileTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  profileTabActive: {
    borderBottomColor: '#38BDF8',
    backgroundColor: 'rgba(56,189,248,0.04)',
  },
  profileTabText: { fontSize: 12, color: '#4B5563', fontWeight: '600' },
  profileTabTextActive: { color: '#38BDF8', fontWeight: '700' },

  // ─── Editable name ──────────────────────────────────────────────
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  nameEditIcon: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  nameEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
    width: '90%',
  },
  nameEditInput: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.3)',
    textAlign: 'center',
  },
  nameEditConfirm: {
    backgroundColor: 'rgba(16,185,129,0.15)',
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.3)',
  },
  nameEditCancel: {
    backgroundColor: 'rgba(239,68,68,0.1)',
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.25)',
  },

  // ─── Expandable order cards ──────────────────────────────────────
  orderCardExpanded: {
    borderColor: 'rgba(167,139,250,0.35)',
    backgroundColor: 'rgba(167,139,250,0.04)',
  },
  orderExpandedSection: { marginTop: 4 },
  orderExpandedDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginVertical: 10,
  },
  orderExpandedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
  },
  orderExpandedDot: { color: '#4B5563', marginRight: 6, fontSize: 10 },
  orderExpandedItemName: { flex: 1, fontSize: 12, color: '#94A3B8' },
  orderExpandedItemPrice: { fontSize: 12, fontWeight: '700', color: '#ffffff' },

  // ─── Avatar picker overlay ───────────────────────────────────────
  avatarPickerOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'flex-end',
    zIndex: 100,
  },
  avatarPickerSheet: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.12)',
  },
  avatarPickerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#ffffff',
    textAlign: 'center',
    marginBottom: 20,
  },
  avatarPickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    gap: 10,
    marginBottom: 20,
  },
  avatarPickerEmoji: {
    width: 58,
    height: 58,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  avatarPickerEmojiActive: {
    backgroundColor: 'rgba(56,189,248,0.15)',
    borderColor: '#38BDF8',
    borderWidth: 2,
  },
  avatarPickerClose: {
    backgroundColor: 'rgba(239,68,68,0.08)',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.2)',
  },
  avatarPickerCloseText: { color: '#EF4444', fontWeight: '700', fontSize: 14 },

  // ─── Achievement toast ───────────────────────────────────────────
  achievementToast: {
    position: 'absolute',
    bottom: 20,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.3)',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
    gap: 10,
  },
  achievementToastIcon: { fontSize: 28 },
  achievementToastLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 2,
  },
  achievementToastDesc: { fontSize: 11, color: '#64748B' },
  achievementToastBadge: {
    backgroundColor: 'rgba(16,185,129,0.15)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.3)',
  },
  achievementToastBadgeText: { fontSize: 10, color: '#10B981', fontWeight: '800' },

  // ─── GPS / Location styles ───────────────────────────────────────
  useLocationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(56,189,248,0.08)',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.25)',
  },
  useLocationBtnText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#38BDF8',
  },
  locSuccessDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  locErrorText: {
    fontSize: 11,
    color: '#F59E0B',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  pinOptionGps: {
    borderColor: 'rgba(56,189,248,0.3)',
    backgroundColor: 'rgba(56,189,248,0.04)',
  },
  gpsBadge: {
    backgroundColor: 'rgba(56,189,248,0.12)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.2)',
  },
  gpsBadgeText: { fontSize: 9, color: '#38BDF8', fontWeight: '800' },
  pinDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 10,
    gap: 8,
  },
  pinDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  pinDividerText: {
    fontSize: 9,
    color: '#374151',
    fontWeight: '700',
    letterSpacing: 1,
  },

  // Delivery addresses modal
  modalSectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#4B5563',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginTop: 20,
    marginBottom: 8,
  },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.02)',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.04)',
  },
  addressCardActive: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(16,185,129,0.03)',
  },
  addressCardIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(56,189,248,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addressCardIconContainerActive: {
    backgroundColor: 'rgba(16,185,129,0.08)',
  },
  addressCardLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  activeBadgeContainer: {
    backgroundColor: 'rgba(16,185,129,0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  activeLabelBadge: {
    fontSize: 8,
    fontWeight: '800',
    color: '#10B981',
    letterSpacing: 0.5,
  },
  addressCardLine: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 3,
    lineHeight: 16,
  },
  addressCardCity: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  addressCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 8,
  },
  addressCardActionBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  addAddressBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.2)',
    borderStyle: 'dashed',
    backgroundColor: 'rgba(56,189,248,0.02)',
    marginTop: 4,
    marginBottom: 20,
  },
  addAddressBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#38BDF8',
  },

  // Address form modal
  formOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'flex-end',
  },
  formSheet: {
    backgroundColor: '#090D16',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingBottom: 36,
    maxHeight: SCREEN_HEIGHT * 0.9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 16,
  },
  formLabelText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 16,
    marginBottom: 8,
  },
  labelButtonRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  labelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.04)',
    alignItems: 'center',
  },
  labelBtnActive: {
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(56,189,248,0.05)',
  },
  labelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#94A3B8',
  },
  labelBtnTextActive: {
    color: '#38BDF8',
    fontWeight: '700',
  },
  formInput: {
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    color: '#ffffff',
    fontSize: 13,
    minHeight: 70,
    textAlignVertical: 'top',
  },
  formSubText: {
    fontSize: 11,
    color: '#4B5563',
    marginBottom: 10,
  },
  pinFormOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.01)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.03)',
  },
  pinFormOptionActive: {
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(56,189,248,0.02)',
  },
  pinFormCode: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  pinFormCity: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 1,
  },
  radioDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#4B5563',
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioDotActive: {
    borderColor: '#38BDF8',
  },
  radioDotInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#38BDF8',
  },
  formActionRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  formBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formCancelBtn: {
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  formCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#94A3B8',
  },
  formSaveBtn: {
    backgroundColor: '#38BDF8',
  },
  formSaveBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#090D16',
  },

  // Cart Optimizer Deliver to Bar
  cartDeliveryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#1E293B',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  cartDeliveryLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#10B981',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  cartDeliveryValue: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 1,
  },
  cartDeliveryChangeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  cartDeliveryChangeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#38BDF8',
  },

  // Wishlist Tab styles
  emptyWishlistCard: {
    paddingVertical: 32,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(255,255,255,0.01)',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyWishlistTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 6,
  },
  emptyWishlistSub: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 16,
  },
  emptyWishlistBtn: {
    backgroundColor: 'rgba(56,189,248,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.25)',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  emptyWishlistBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#38BDF8',
  },
  wishListItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.04)',
  },
  wishListItemImg: {
    width: 54,
    height: 54,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.03)',
    marginRight: 12,
  },
  wishListItemBrand: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  wishListItemName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
    marginTop: 2,
  },
  wishListItemQty: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 1,
  },
  wishListItemPrice: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  wishListItemActions: {
    alignItems: 'flex-end',
    gap: 8,
  },
  wishListItemCartBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(56,189,248,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.25)',
  },
  wishListItemCartBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#38BDF8',
  },
  wishListItemRemoveBtn: {
    padding: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(239,68,68,0.06)',
  },
  storeRadioCircle: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#4B5563',
    marginRight: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  storeRadioDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
