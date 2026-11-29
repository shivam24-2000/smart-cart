import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight, Check, LocateFixed, MapPin, ShoppingBag, Smartphone, Sparkles } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import {
  NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, PressableScale, StoreBadge } from '../components/ui';
import { detectPlace } from '../lib/location';
import { PINCODES, STORE_IDS } from '../mockData';
import { useUserStore } from '../store/user';
import { makeStyles, radius, space, useTheme } from '../theme';
import { tr } from '../i18n';
import { LanguageButton, LanguageSheet } from '../components/LanguageSheet';

const SLIDES = [
  {
    icon: ShoppingBag,
    title: 'One search,\nfour apps',
    body: 'See Blinkit, Zepto, Instamart and BigBasket prices side by side for the same product.',
  },
  {
    icon: Sparkles,
    title: 'We find the\ncheapest cart',
    body: 'We add delivery and platform fees, then tell you whether one app or a split order costs least.',
  },
  {
    icon: Smartphone,
    title: 'Order in the apps\nyou already use',
    body: 'We open each item in the right app. You pay there as usual, and we keep track of what you saved.',
  },
];

export function Onboarding() {
  const s = useStyles();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);
  const last = SLIDES.length; // index of the location step
  const [langOpen, setLangOpen] = useState(false);

  const go = (i: number) => {
    scroller.current?.scrollTo({ x: i * width, animated: true });
    setPage(i);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPage(Math.round(e.nativeEvent.contentOffset.x / width));

  return (
    <LinearGradient colors={[t.heroFrom, t.heroTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.root}>
      <View style={[s.blob, { width: 320, height: 320, top: -120, right: -120 }]} />
      <View style={[s.blob, { width: 200, height: 200, bottom: 120, left: -90 }]} />

      <View style={[s.topBar, { paddingTop: insets.top + space.sm }]}>
        <View style={s.dots}>
          {[...SLIDES, null].map((_, i) => <View key={i} style={[s.dot, i === page && s.dotOn]} />)}
        </View>
        <View style={s.topRight}>
          <LanguageButton light onPress={() => setLangOpen(true)} />
          {page < last && (
            <Pressable onPress={() => go(last)} hitSlop={12} accessibilityRole="button">
              <Text style={s.skip}>{tr('Skip')}</Text>
            </Pressable>
          )}
        </View>
      </View>
      <LanguageSheet visible={langOpen} onClose={() => setLangOpen(false)} />

      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
      >
        {SLIDES.map(({ icon: Icon, title, body }, i) => (
          <View key={i} style={[s.slide, { width }]}>
            <View style={s.art}>
              {i === 0 ? (
                <View style={s.badgeGrid}>
                  {STORE_IDS.map((id) => <StoreBadge key={id} id={id} size={64} />)}
                </View>
              ) : (
                <View style={s.iconRing}><Icon size={56} color="#FFFFFF" strokeWidth={1.8} /></View>
              )}
            </View>
            <Text style={s.title}>{tr(title)}</Text>
            <Text style={s.body}>{tr(body)}</Text>
          </View>
        ))}
        <View style={[s.slide, { width }]}>
          <LocationStep />
        </View>
      </ScrollView>

      {page < last && (
        <View style={[s.footer, { paddingBottom: insets.bottom + space.lg }]}>
          <Button
            variant="ink"
            label={page === last - 1 ? tr('Set my location') : tr('Next')}
            onPress={() => go(page + 1)}
            iconRight={<ArrowRight size={18} color={t.onInk} />}
          />
        </View>
      )}
    </LinearGradient>
  );
}

function LocationStep() {
  const s = useStyles();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);
  const current = useUserStore((st) => st.location);
  const [chosen, setChosen] = useState<{ code: string; city: string } | null>(null);

  const finish = (loc: { code: string; city: string }) => {
    useUserStore.getState().setLocation(loc);
    useUserStore.getState().finishOnboarding();
  };

  const gps = async () => {
    setLocating(true);
    setError('');
    try {
      const p = await detectPlace();
      finish({ code: p.pincode, city: p.city });
    } catch (e: any) {
      setError(e?.message ?? tr('Couldn’t detect your location.'));
    } finally {
      setLocating(false);
    }
  };

  const manual = () => {
    if (!/^\d{6}$/.test(pin)) return setError(tr('Enter a 6-digit pincode.'));
    finish({ code: pin, city: PINCODES.find((p) => p.code === pin)?.city ?? `Pincode ${pin}` });
  };

  return (
    <ScrollView contentContainerStyle={[s.locWrap, { paddingBottom: insets.bottom + space.xl }]} keyboardShouldPersistTaps="handled">
      <View style={s.iconRingSmall}><MapPin size={32} color="#FFFFFF" /></View>
      <Text style={s.title}>{tr('Where should we\ndeliver?')}</Text>
      <Text style={s.body}>{tr('Prices and stock change by area, so we compare for your pincode.')}</Text>

      <Button variant="ink" label={tr('Use my current location')} loading={locating} onPress={gps}
        icon={<LocateFixed size={18} color={t.onInk} />} style={{ marginTop: space.xl }} />

      <View style={s.orRow}><View style={s.orLine} /><Text style={s.orText}>{tr('or')}</Text><View style={s.orLine} /></View>

      <View style={s.pinRow}>
        <TextInput
          style={[s.pinInput, pin ? s.pinInputFilled : null]}
          value={pin}
          onChangeText={(v) => { setPin(v.replace(/\D/g, '')); setError(''); }}
          placeholder={tr('Enter pincode')}
          placeholderTextColor="rgba(255,255,255,0.6)"
          keyboardType="number-pad"
          maxLength={6}
          onSubmitEditing={manual}
          returnKeyType="done"
          accessibilityLabel={tr('Pincode')}
        />
        <PressableScale onPress={manual} style={[s.pinGo, pin.length === 6 && s.pinGoReady]} accessibilityLabel={tr('Use this pincode')}>
          <ArrowRight size={20} color={pin.length === 6 ? t.heroFrom : '#FFFFFF'} />
        </PressableScale>
      </View>
      {error ? <Text style={s.error}>{error}</Text> : null}

      <Text style={s.popular}>{tr('POPULAR AREAS')}</Text>
      <View style={s.areaGrid}>
        {PINCODES.map((p) => {
          const on = (chosen ?? current).code === p.code && !!chosen;
          return (
            <PressableScale key={p.code} onPress={() => { setChosen(p); finish(p); }} style={[s.area, on && s.areaOn]}>
              <Text style={s.areaCity} numberOfLines={1}>{p.city.split(' (')[0]}</Text>
              <Text style={s.areaCode}>{p.code}</Text>
              {on && <View style={s.areaCheck}><Check size={12} color={t.heroFrom} strokeWidth={3} /></View>}
            </PressableScale>
          );
        })}
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1 },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.07)' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl, paddingBottom: space.sm },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotOn: { width: 24, backgroundColor: '#FFFFFF' },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  skip: { fontSize: 15, fontWeight: '700', color: 'rgba(255,255,255,0.9)' },

  slide: { flex: 1, paddingHorizontal: space.xl, justifyContent: 'center' },
  art: { alignItems: 'center', marginBottom: 48 },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', width: 152, gap: 24, justifyContent: 'center', transform: [{ rotate: '-8deg' }] },
  iconRing: {
    width: 140, height: 140, borderRadius: 70, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)',
  },
  iconRingSmall: {
    width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: space.xl,
    backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)',
  },
  title: { fontSize: 34, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.8, lineHeight: 40 },
  body: { fontSize: 16, fontWeight: '500', color: 'rgba(255,255,255,0.88)', lineHeight: 24, marginTop: space.md },

  footer: { paddingHorizontal: space.xl, paddingTop: space.md },

  locWrap: { flexGrow: 1, justifyContent: 'center', paddingTop: space.xl },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginVertical: space.lg },
  orLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.25)' },
  orText: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.75)' },
  pinRow: { flexDirection: 'row', gap: space.sm },
  pinInput: {
    flex: 1, height: 52, borderRadius: radius.md, paddingHorizontal: space.lg, fontSize: 17, fontWeight: '700',
    color: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)',
  },
  pinInputFilled: { letterSpacing: 3 },
  pinGo: { width: 52, height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  pinGoReady: { backgroundColor: '#FFFFFF' },
  error: { fontSize: 13, fontWeight: '600', color: '#FFE4D6', marginTop: space.sm },
  popular: { fontSize: 11, fontWeight: '800', color: 'rgba(255,255,255,0.7)', letterSpacing: 1, marginTop: space.xl, marginBottom: space.sm },
  areaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  area: {
    width: '48.5%', padding: space.md, borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)',
  },
  areaOn: { backgroundColor: 'rgba(255,255,255,0.25)', borderColor: '#FFFFFF' },
  areaCity: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  areaCode: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.75)', marginTop: 2 },
  areaCheck: { position: 'absolute', top: 10, right: 10, width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
}));
