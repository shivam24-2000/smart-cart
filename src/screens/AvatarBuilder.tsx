import * as Haptics from 'expo-haptics';
import { Check, Shuffle, X } from 'lucide-react-native';
import React, { memo, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { Button, PressableScale } from '../components/ui';
import {
  AVATAR_OPTIONS, avatarSvg, DEFAULT_AVATAR, randomAvatar, type AvatarConfig, type AvatarPart,
} from '../lib/avatar';
import { elevation, font, makeStyles, radius, space, useTheme } from '../theme';
import { tr } from '../i18n';

const TABS: { part: AvatarPart; label: string; kind: 'shape' | 'color' }[] = [
  { part: 'skin', label: 'Skin', kind: 'color' },
  { part: 'hair', label: 'Hair', kind: 'shape' },
  { part: 'hairColor', label: 'Hair colour', kind: 'color' },
  { part: 'eyes', label: 'Eyes', kind: 'shape' },
  { part: 'eyebrows', label: 'Eyebrows', kind: 'shape' },
  { part: 'mouth', label: 'Mouth', kind: 'shape' },
  { part: 'beard', label: 'Beard', kind: 'shape' },
  { part: 'glasses', label: 'Glasses', kind: 'shape' },
  { part: 'clothing', label: 'Outfit', kind: 'shape' },
  { part: 'clothesColor', label: 'Outfit colour', kind: 'color' },
  { part: 'background', label: 'Background', kind: 'color' },
];

interface Props {
  visible: boolean;
  initial: AvatarConfig | null;
  onClose: () => void;
  /** Persist the avatar; return an error message or null. */
  onSave: (cfg: AvatarConfig) => Promise<string | null>;
}

export function AvatarBuilder({ visible, initial, onClose, onSave }: Props) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? <Builder initial={initial ?? DEFAULT_AVATAR} isNew={!initial} onClose={onClose} onSave={onSave} /> : null}
    </Modal>
  );
}

function Builder({ initial, isNew, onClose, onSave }: { initial: AvatarConfig; isNew: boolean; onClose: () => void; onSave: Props['onSave'] }) {
  const s = useStyles();
  const t = useTheme();
  const [cfg, setCfg] = useState<AvatarConfig>(initial);
  const [tab, setTab] = useState<AvatarPart>('skin');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const dirty = isNew || JSON.stringify(cfg) !== JSON.stringify(initial);
  const current = TABS.find((x) => x.part === tab)!;
  const preview = useMemo(() => avatarSvg(cfg), [cfg]);

  const set = (part: AvatarPart, value: string) => {
    Haptics.selectionAsync();
    setCfg((c) => ({ ...c, [part]: value }));
    setError('');
  };

  const close = () => {
    if (!dirty || (isNew && JSON.stringify(cfg) === JSON.stringify(initial))) return onClose();
    Alert.alert(tr('Discard this avatar?'), tr('Your changes haven’t been saved.'), [
      { text: tr('Keep editing'), style: 'cancel' },
      { text: tr('Discard'), style: 'destructive', onPress: onClose },
    ]);
  };

  const save = async () => {
    setSaving(true);
    const err = await onSave(cfg);
    setSaving(false);
    if (err) {
      setError(err);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onClose();
  };

  const surprise = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setCfg(randomAvatar());
  };

  const selectedLabel = AVATAR_OPTIONS[tab].find((x) => x.value === cfg[tab])?.label;

  return (
    <SafeAreaView style={s.screen} edges={['bottom']}>
      <View style={s.header}>
        <Pressable onPress={close} hitSlop={10} accessibilityLabel={tr('Close')}><X size={22} color={t.text} /></Pressable>
        <Text style={s.headerTitle}>{isNew ? tr('Create your avatar') : tr('Edit avatar')}</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={s.previewWrap}>
        <View style={s.preview}><SvgXml xml={preview} width={168} height={168} /></View>
        <PressableScale onPress={surprise} style={s.surprise} accessibilityLabel={tr('Random avatar')}>
          <Shuffle size={15} color={t.primary} />
          <Text style={s.surpriseText}>{tr('Surprise me')}</Text>
        </PressableScale>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs} style={{ flexGrow: 0 }}>
        {TABS.map((x) => (
          <Pressable key={x.part} onPress={() => setTab(x.part)} style={[s.tab, tab === x.part && s.tabOn]}
            accessibilityRole="tab" accessibilityState={{ selected: tab === x.part }}>
            <Text style={[s.tabText, tab === x.part && s.tabTextOn]}>{tr(x.label)}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={s.selected}>{tr(current.label)}: <Text style={s.selectedValue}>{selectedLabel ? tr(selectedLabel) : ''}</Text></Text>

      <ScrollView contentContainerStyle={s.options} style={{ flex: 1 }}>
        {current.kind === 'color' ? (
          <View style={s.swatches}>
            {AVATAR_OPTIONS[tab].map((opt) => {
              const on = cfg[tab] === opt.value;
              return (
                <Pressable key={opt.value} onPress={() => set(tab, opt.value)} style={s.swatchCell}
                  accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={tr(opt.label)}>
                  <View style={[s.swatch, { backgroundColor: `#${opt.value}` }, on && s.swatchOn]}>
                    {on && <Check size={18} color={isLight(opt.value) ? '#1F2937' : '#FFFFFF'} strokeWidth={3} />}
                  </View>
                  <Text style={[s.optLabel, on && s.optLabelOn]} numberOfLines={1}>{tr(opt.label)}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={s.grid}>
            {AVATAR_OPTIONS[tab].map((opt) => (
              <OptionThumb key={opt.value} cfg={cfg} part={tab} value={opt.value} label={tr(opt.label)}
                selected={cfg[tab] === opt.value} onPress={() => set(tab, opt.value)} />
            ))}
          </View>
        )}
      </ScrollView>

      <View style={s.footer}>
        {error ? <Text style={s.error}>{error}</Text> : null}
        <Button label={isNew ? tr('Use this avatar') : tr('Save avatar')} onPress={save} loading={saving} disabled={!dirty} />
      </View>
    </SafeAreaView>
  );
}

/** Mini avatar showing the current look with one part swapped. */
const OptionThumb = memo(function OptionThumb({ cfg, part, value, label, selected, onPress }: {
  cfg: AvatarConfig; part: AvatarPart; value: string; label: string; selected: boolean; onPress: () => void;
}) {
  const s = useStyles();
  const xml = useMemo(() => avatarSvg({ ...cfg, [part]: value }), [cfg, part, value]);
  return (
    <Pressable onPress={onPress} style={s.thumbCell} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={label}>
      <View style={[s.thumb, selected && s.thumbOn]}><SvgXml xml={xml} width={68} height={68} /></View>
      <Text style={[s.optLabel, selected && s.optLabelOn]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
});

const isLight = (hex: string) => {
  const n = parseInt(hex, 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 170;
};

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingVertical: space.md },
  headerTitle: { ...font.h3, color: t.text },
  previewWrap: { alignItems: 'center', gap: space.md, paddingBottom: space.lg },
  preview: { width: 168, height: 168, borderRadius: 84, overflow: 'hidden', ...elevation(t, 2) },
  surprise: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34,
    borderRadius: radius.pill, backgroundColor: t.primarySoft,
  },
  surpriseText: { fontSize: 13, fontWeight: '800', color: t.primary },
  tabs: { gap: 8, paddingHorizontal: space.lg, paddingBottom: space.sm },
  tab: { paddingHorizontal: 14, height: 36, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: t.surfaceAlt },
  tabOn: { backgroundColor: t.ink },
  tabText: { fontSize: 13, fontWeight: '600', color: t.textMuted },
  tabTextOn: { color: t.onInk, fontWeight: '800' },
  selected: { fontSize: 13, fontWeight: '600', color: t.textMuted, paddingHorizontal: space.lg, paddingTop: space.sm },
  selectedValue: { color: t.text, fontWeight: '800' },
  options: { padding: space.lg, paddingTop: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  thumbCell: { width: '22%', alignItems: 'center', gap: 4 },
  thumb: { width: 72, height: 72, borderRadius: 36, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceAlt },
  thumbOn: { borderColor: t.primary, borderWidth: 3 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  swatchCell: { width: 64, alignItems: 'center', gap: 6 },
  swatch: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: t.border },
  swatchOn: { borderWidth: 3, borderColor: t.primary },
  optLabel: { fontSize: 11, fontWeight: '600', color: t.textMuted, textAlign: 'center' },
  optLabelOn: { color: t.text, fontWeight: '800' },
  footer: { padding: space.lg, gap: space.sm, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.surface },
  error: { fontSize: 13, fontWeight: '600', color: t.danger, textAlign: 'center' },
}));
