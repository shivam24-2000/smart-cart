import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { makeStyles, radius, space } from '../theme';
import { tr } from '../i18n';

interface ToastOptions {
  /** Optional button, e.g. "Undo" or "View cart". */
  action?: { label: string; onPress: () => void };
  duration?: number;
}

interface ToastState {
  message: string | null;
  options: ToastOptions;
  key: number;
  show: (message: string, options?: ToastOptions) => void;
  hide: () => void;
}

export const useToast = create<ToastState>()((set) => ({
  message: null,
  options: {},
  key: 0,
  show: (message, options = {}) => set((s) => ({ message, options, key: s.key + 1 })),
  hide: () => set({ message: null, options: {} }),
}));

export const toast = (message: string, options?: ToastOptions) => useToast.getState().show(message, options);

/** Single global toast, rendered once at the app root, above the tab bar. */
export function ToastHost() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { message, options, key, hide } = useToast();
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return;
    anim.setValue(0);
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 6 }).start();
    const duration = options.duration ?? (options.action ? 4500 : 2800);
    const t = setTimeout(() => {
      Animated.timing(anim, { toValue: 0, duration: 160, useNativeDriver: true }).start(({ finished }) => finished && hide());
    }, duration);
    return () => clearTimeout(t);
  }, [key, message, options, anim, hide]);

  if (!message) return null;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[s.wrap, {
        bottom: insets.bottom + 150,
        opacity: anim,
        transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
      }]}
    >
      <View style={s.toast} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Text style={s.text} numberOfLines={2}>{message}</Text>
        {options.action ? (
          <Pressable
            onPress={() => { options.action!.onPress(); hide(); }}
            hitSlop={10}
            style={s.action}
            accessibilityRole="button"
            accessibilityLabel={options.action.label}
          >
            <Text style={s.actionText}>{options.action.label}</Text>
          </Pressable>
        ) : (
          <Pressable onPress={hide} hitSlop={10} accessibilityLabel={tr('Dismiss')}><Text style={s.dismiss}>✕</Text></Pressable>
        )}
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { position: 'absolute', left: space.lg, right: space.lg, zIndex: 100 },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    backgroundColor: t.dark ? '#26312B' : '#14201A', borderRadius: radius.md,
    paddingVertical: 12, paddingLeft: space.lg, paddingRight: space.md,
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
  text: { flex: 1, fontSize: 14, fontWeight: '600', color: '#FFFFFF', lineHeight: 19 },
  action: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(110,231,176,0.16)' },
  actionText: { fontSize: 13, fontWeight: '800', color: '#6EE7B0', letterSpacing: 0.2 },
  dismiss: { fontSize: 14, color: 'rgba(255,255,255,0.6)', paddingHorizontal: 4 },
}));
