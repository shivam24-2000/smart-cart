import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { Minus, Plus } from 'lucide-react-native';
import React, { memo, useRef } from 'react';
import {
  ActivityIndicator, Animated, Pressable, PressableProps, StyleProp, StyleSheet, Text, View, ViewStyle,
} from 'react-native';
import { STORE_BRAND, STORE_ICONS } from '../brand';
import { STORES } from '../mockData';
import { elevation, font, makeStyles, radius, space, useTheme } from '../theme';
import type { StoreId } from '../types';
import { tr } from '../i18n';

// ─── PressableScale: subtle shrink on press (native-driver animation) ───────
type PressableScaleProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; scaleTo?: number };

const OUTER_KEYS = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'minWidth', 'maxWidth',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'position', 'top', 'bottom', 'left', 'right', 'zIndex',
]);

export function PressableScale({ style, scaleTo = 0.97, children, onPressIn, onPressOut, ...rest }: PressableScaleProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 4 }).start();
  // Layout props must sit on the outer Pressable so `flex: 1`, margins and absolute
  // positioning work; everything visual goes on the animated inner view.
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, any>;
  const outer: Record<string, any> = {};
  const inner: Record<string, any> = {};
  for (const [k, v] of Object.entries(flat)) (OUTER_KEYS.has(k) ? outer : inner)[k] = v;
  if (outer.flex !== undefined || outer.width !== undefined || outer.position === 'absolute') inner.flexGrow = 1;
  return (
    <Pressable
      {...rest}
      style={outer}
      onPressIn={(e) => { to(scaleTo); onPressIn?.(e); }}
      onPressOut={(e) => { to(1); onPressOut?.(e); }}
    >
      <Animated.View style={[inner, { transform: [{ scale }] }]}>{children as React.ReactNode}</Animated.View>
    </Pressable>
  );
}

// ─── Button ────────────────────────────────────────────────────────────────
interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'ink';
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}

export const Button = memo(function Button({
  label, onPress, variant = 'primary', icon, iconRight, disabled, loading, style, compact,
}: ButtonProps) {
  const s = useStyles();
  const t = useTheme();
  const container = { primary: s.btnPrimary, secondary: s.btnSecondary, ghost: s.btnGhost, danger: s.btnSecondary, ink: s.btnInk }[variant];
  const color = { primary: t.onPrimary, secondary: t.text, ghost: t.primary, danger: t.danger, ink: t.onInk }[variant];
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[s.btn, compact && s.btnCompact, container, disabled && { opacity: 0.45 }, style]}
    >
      {loading ? <ActivityIndicator color={color} /> : (
        <>
          {icon}
          <Text style={[s.btnText, compact && s.btnTextCompact, { color }]} numberOfLines={compact ? 1 : 2}>{label}</Text>
          {iconRight}
        </>
      )}
    </PressableScale>
  );
});

// ─── Chip ──────────────────────────────────────────────────────────────────
export const Chip = memo(function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const s = useStyles();
  return (
    <PressableScale onPress={onPress} style={[s.chip, active && s.chipActive]} accessibilityState={{ selected: active }}>
      <Text style={[s.chipText, active && s.chipTextActive]}>{label}</Text>
    </PressableScale>
  );
});

// ─── Segmented control ─────────────────────────────────────────────────────
export function Segmented<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const s = useStyles();
  return (
    <View style={s.segment}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          onPress={() => { Haptics.selectionAsync(); onChange(o.value); }}
          style={[s.segmentItem, o.value === value && s.segmentItemActive]}
          accessibilityRole="button"
          accessibilityState={{ selected: o.value === value }}
        >
          <Text style={[s.segmentText, o.value === value && s.segmentTextActive]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// ─── Store badge (monogram) and label ──────────────────────────────────────
/** The store's official app icon (bundled, so it shows instantly and offline). */
export const StoreBadge = memo(function StoreBadge({ id, size = 24, dim }: { id: StoreId; size?: number; dim?: boolean }) {
  const s = useStyles();
  return (
    <View style={[s.badgeCircle, { width: size, height: size, borderRadius: size * 0.24, backgroundColor: STORE_BRAND[id].bg }, dim && { opacity: 0.35 }]}>
      <Image
        source={STORE_ICONS[id]}
        style={{ width: size, height: size }}
        contentFit="cover"
        cachePolicy="memory"
        accessibilityLabel={tr('{store} logo', { store: STORES[id].name })}
      />
    </View>
  );
});

export const StoreLabel = memo(function StoreLabel({ id, size = 'small', muted }: { id: StoreId; size?: 'small' | 'body'; muted?: boolean }) {
  const s = useStyles();
  return (
    <View style={s.storeLabel}>
      <StoreBadge id={id} size={size === 'body' ? 26 : 20} dim={muted} />
      <Text style={[size === 'body' ? s.storeNameBody : s.storeName, muted && s.muted]} numberOfLines={1}>
        {STORES[id].name}
      </Text>
    </View>
  );
});

// ─── Estimate / live badge ─────────────────────────────────────────────────
export const SourceBadge = memo(function SourceBadge({ source }: { source?: 'live' | 'estimate' }) {
  const s = useStyles();
  if (source === 'live') return <Text style={[s.badge, s.badgeLive]}>{tr('● LIVE')}</Text>;
  return <Text style={[s.badge, s.badgeEst]}>{tr('EST.')}</Text>;
});

// ─── Quantity stepper / add button ─────────────────────────────────────────
export const QtyControl = memo(function QtyControl({ qty, onAdd, onRemove, size = 'small' }: {
  qty: number;
  onAdd: () => void;
  onRemove: () => void;
  size?: 'small' | 'large';
}) {
  const s = useStyles();
  const t = useTheme();
  const large = size === 'large';
  const add = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onAdd(); };
  const remove = () => { Haptics.selectionAsync(); onRemove(); };
  const icon = large ? 18 : 15;
  if (qty === 0) {
    return (
      <PressableScale onPress={add} style={[s.addBtn, large && s.qtyLarge]} hitSlop={6} accessibilityLabel={tr('Add to cart')} scaleTo={0.92}>
        <Plus size={icon} color={t.onPrimary} strokeWidth={3} />
        <Text style={[s.addText, large && s.addTextLarge]}>{tr('ADD')}</Text>
      </PressableScale>
    );
  }
  return (
    <View style={[s.stepper, large && s.qtyLarge]}>
      <Pressable onPress={remove} style={s.stepBtn} hitSlop={6} accessibilityLabel={tr('Remove one')}>
        <Minus size={icon} color={t.primary} strokeWidth={3} />
      </Pressable>
      <Text style={[s.stepCount, large && s.addTextLarge]}>{qty}</Text>
      <Pressable onPress={add} style={s.stepBtn} hitSlop={6} accessibilityLabel={tr('Add one')}>
        <Plus size={icon} color={t.primary} strokeWidth={3} />
      </Pressable>
    </View>
  );
});

// ─── Layout helpers ────────────────────────────────────────────────────────
export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  return <View style={[s.card, style]}>{children}</View>;
}

export function SectionTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.sectionRow}>
      <View style={{ flex: 1 }}>
        <Text style={s.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={s.sectionSub}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: React.ReactNode; title: string; body?: string; action?: React.ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.empty}>
      {icon ? <View style={s.emptyIcon}>{icon}</View> : null}
      <Text style={s.emptyTitle}>{title}</Text>
      {body ? <Text style={s.emptyBody}>{body}</Text> : null}
      {action}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  btn: {
    minHeight: 52, borderRadius: radius.md, paddingHorizontal: space.lg,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
  },
  btnCompact: { minHeight: 38, paddingHorizontal: space.md, borderRadius: radius.sm },
  btnPrimary: { backgroundColor: t.primary, ...elevation(t, 2) },
  btnSecondary: { backgroundColor: t.surfaceAlt },
  btnGhost: { backgroundColor: 'transparent' },
  btnInk: { backgroundColor: t.ink },
  btnText: { fontSize: 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  btnTextCompact: { fontSize: 13, fontWeight: '700' },

  chip: {
    paddingHorizontal: 14, height: 34, borderRadius: radius.pill, justifyContent: 'center',
    backgroundColor: t.surface, borderWidth: 1, borderColor: t.border,
  },
  chipActive: { backgroundColor: t.ink, borderColor: t.ink },
  chipText: { fontSize: 13, color: t.textMuted, fontWeight: '600' },
  chipTextActive: { color: t.onInk },

  segment: { flexDirection: 'row', backgroundColor: t.surfaceAlt, borderRadius: radius.md, padding: 4 },
  segmentItem: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  segmentItemActive: { backgroundColor: t.surface, ...elevation(t, 1) },
  segmentText: { fontSize: 13, color: t.textMuted, fontWeight: '600' },
  segmentTextActive: { color: t.text, fontWeight: '700' },

  badgeCircle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  storeLabel: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  storeName: { fontSize: 13, color: t.text, fontWeight: '600', flexShrink: 1 },
  storeNameBody: { fontSize: 15, color: t.text, fontWeight: '700', flexShrink: 1 },
  muted: { color: t.textSubtle },

  badge: { fontSize: 9, fontWeight: '800', letterSpacing: 0.6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  badgeLive: { color: t.primary, backgroundColor: t.primarySoft },
  badgeEst: { color: t.textSubtle, backgroundColor: t.surfaceAlt },

  addBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3,
    height: 36, minWidth: 78, paddingHorizontal: space.md, borderRadius: radius.sm,
    backgroundColor: t.primary, ...elevation(t, 1),
  },
  addText: { fontSize: 13, fontWeight: '800', color: t.onPrimary, letterSpacing: 0.4 },
  addTextLarge: { fontSize: 16 },
  qtyLarge: { height: 52, minWidth: 150, borderRadius: radius.md },
  stepper: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    height: 36, minWidth: 78, borderRadius: radius.sm, backgroundColor: t.primarySoft,
    borderWidth: 1.5, borderColor: t.primary,
  },
  stepBtn: { paddingHorizontal: 9, height: '100%', justifyContent: 'center' },
  stepCount: { fontSize: 14, fontWeight: '800', color: t.primary, minWidth: 16, textAlign: 'center' },

  card: { backgroundColor: t.surface, borderRadius: radius.lg, padding: space.lg, ...elevation(t, 1), borderWidth: t.dark ? 1 : 0, borderColor: t.border },
  sectionRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: space.md, marginTop: space.xl },
  sectionTitle: { ...font.h2, color: t.text },
  sectionSub: { fontSize: 13, color: t.textMuted, marginTop: 2, fontWeight: '500' },

  empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: space.xl, gap: space.sm },
  emptyIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  emptyTitle: { ...font.h2, color: t.text, textAlign: 'center' },
  emptyBody: { fontSize: 15, color: t.textMuted, textAlign: 'center', lineHeight: 22, fontWeight: '500' },
}));
