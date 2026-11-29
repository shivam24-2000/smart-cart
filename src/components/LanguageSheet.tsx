import * as Haptics from 'expo-haptics';
import { Check, Globe, X } from 'lucide-react-native';
import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tr, useLanguage } from '../i18n';
import { LANGUAGES, type LangCode } from '../i18n/languages';
import { useUserStore } from '../store/user';
import { elevation, makeStyles, radius, space, useTheme } from '../theme';

export function LanguageSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const current = useLanguage();

  const pick = (code: LangCode) => {
    Haptics.selectionAsync();
    useUserStore.getState().setLanguage(code);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={s.screen} edges={['bottom']}>
        <View style={s.header}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{tr('Choose language')}</Text>
            {/* Always also in English, in case the current language isn't one you read */}
            {current !== 'en' && <Text style={s.subtitle}>Choose language</Text>}
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={tr('Close')}><X size={22} color={t.text} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={s.content}>
          <View style={s.list}>
            {LANGUAGES.map((l, i) => {
              const on = l.code === current;
              return (
                <Pressable key={l.code} onPress={() => pick(l.code)} style={[s.row, i > 0 && s.divider, on && s.rowOn]}
                  accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${l.native}, ${l.english}`}>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.native, on && { color: t.primary }]}>{l.native}</Text>
                    {l.code !== 'en' && <Text style={s.english}>{l.english}</Text>}
                  </View>
                  {on && <View style={s.check}><Check size={14} color={t.onPrimary} strokeWidth={3} /></View>}
                </Pressable>
              );
            })}
          </View>
          <Text style={s.note}>{tr('Product and brand names stay as they appear in the stores.')}</Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

/** Compact "🌐 हिन्दी" button that opens the picker. */
export function LanguageButton({ onPress, light }: { onPress: () => void; light?: boolean }) {
  const s = useStyles();
  const t = useTheme();
  const current = useLanguage();
  const name = LANGUAGES.find((l) => l.code === current)?.native ?? 'English';
  return (
    <Pressable onPress={onPress} hitSlop={8} style={[s.pill, light && s.pillLight]} accessibilityRole="button"
      accessibilityLabel={`${tr('Language')}: ${name}`}>
      <Globe size={14} color={light ? '#FFFFFF' : t.text} />
      <Text style={[s.pillText, light && { color: '#FFFFFF' }]}>{name}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  title: { fontSize: 20, fontWeight: '800', color: t.text },
  subtitle: { fontSize: 13, fontWeight: '500', color: t.textMuted, marginTop: 2 },
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.md },
  list: { backgroundColor: t.surface, borderRadius: radius.lg, paddingHorizontal: space.lg, borderWidth: t.dark ? 1 : 0, borderColor: t.border, ...elevation(t, 1) },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: space.md },
  rowOn: {},
  divider: { borderTopWidth: 1, borderTopColor: t.border },
  native: { fontSize: 18, fontWeight: '700', color: t.text },
  english: { fontSize: 12, fontWeight: '500', color: t.textMuted, marginTop: 2 },
  check: { width: 24, height: 24, borderRadius: 12, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 12, fontWeight: '500', color: t.textSubtle, lineHeight: 18 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: radius.pill,
    backgroundColor: t.surfaceAlt,
  },
  pillLight: { backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  pillText: { fontSize: 13, fontWeight: '700', color: t.text },
}));
