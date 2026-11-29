import { Check, LocateFixed, MapPin, Plus, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddressForm } from '../components/AddressForm';
import { toast } from '../components/Toast';
import { Button, SectionTitle } from '../components/ui';
import { detectPlace } from '../lib/location';
import { PINCODES } from '../mockData';
import { useUi } from '../store/ui';
import { useUserStore } from '../store/user';
import { font, makeStyles, radius, space, useTheme } from '../theme';
import { tr } from '../i18n';

export function LocationSheet() {
  const open = useUi((s) => s.locationOpen);
  const close = () => useUi.getState().setLocationOpen(false);
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      {open ? <LocationPicker onClose={close} /> : null}
    </Modal>
  );
}

function LocationPicker({ onClose }: { onClose: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const location = useUserStore((st) => st.location);
  const addresses = useUserStore((st) => st.addresses);
  const activeAddressId = useUserStore((st) => st.activeAddressId);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const pick = (code: string, city: string) => {
    const changed = useUserStore.getState().location.code !== code;
    useUserStore.getState().setLocation({ code, city });
    onClose();
    if (changed) toast(tr('Showing prices for {pincode} · {city}', { pincode: code, city: city.split(' (')[0] }));
  };

  const gps = async () => {
    setLocating(true);
    setError('');
    try {
      const p = await detectPlace();
      pick(p.pincode, p.city);
    } catch (e: any) {
      setError(e?.message ?? tr('Couldn’t detect your location.'));
    } finally {
      setLocating(false);
    }
  };

  const manual = () => {
    if (!/^\d{6}$/.test(pin)) return setError(tr('Enter a 6-digit pincode.'));
    const preset = PINCODES.find((p) => p.code === pin);
    pick(pin, preset?.city ?? `Pincode ${pin}`);
  };

  return (
    <SafeAreaView style={s.screen} edges={['bottom']}>
      <View style={s.header}>
        <Text style={s.title}>{tr('Delivery location')}</Text>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={tr('Close')}><X size={22} color={t.text} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={s.hint}>{tr('Prices and stock depend on where you are, so pick where your order will be delivered.')}</Text>
        <Button variant="secondary" label={tr('Use my current location')} loading={locating}
          icon={<LocateFixed size={18} color={t.text} />} onPress={gps} />

        <View style={s.pinRow}>
          <TextInput style={s.input} value={pin} onChangeText={(v) => setPin(v.replace(/\D/g, ''))}
            placeholder={tr('Enter pincode')} placeholderTextColor={t.textSubtle} keyboardType="number-pad" maxLength={6}
            onSubmitEditing={manual} />
          <Button compact label={tr('Go')} onPress={manual} style={{ height: 48, paddingHorizontal: space.xl }} />
        </View>
        {error ? <Text style={s.error}>{error}</Text> : null}

        <SectionTitle title={tr('Saved addresses')} action={
          <Pressable onPress={() => setFormOpen(true)} hitSlop={8} style={s.inline}>
            <Plus size={14} color={t.primary} /><Text style={s.link}>{tr('Add')}</Text>
          </Pressable>
        } />
        <View style={s.list}>
          {addresses.length === 0 && <Text style={[s.hint, { padding: space.lg }]}>{tr('No saved addresses yet.')}</Text>}
          {addresses.map((a, i) => {
            const active = a.id === activeAddressId;
            return (
              <Pressable key={a.id} style={[s.row, i > 0 && s.divider]}
                onPress={() => {
                  const changed = useUserStore.getState().location.code !== a.pincode;
                  useUserStore.getState().selectAddress(a.id);
                  onClose();
                  if (changed) toast(tr('Delivering to {label} · {pincode}', { label: tr(a.label), pincode: a.pincode }));
                }}>
                <MapPin size={18} color={active ? t.primary : t.textMuted} />
                <View style={{ flex: 1 }}>
                  <Text style={s.rowTitle}>{tr(a.label)} · {a.pincode}</Text>
                  <Text style={s.rowSub} numberOfLines={1}>{a.addressLine}, {a.city}</Text>
                </View>
                {active && <Check size={18} color={t.primary} />}
              </Pressable>
            );
          })}
        </View>

        <SectionTitle title={tr('Popular areas')} />
        <View style={s.list}>
          {PINCODES.map((p, i) => (
            <Pressable key={p.code} style={[s.row, i > 0 && s.divider]} onPress={() => pick(p.code, p.city)}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{p.city}</Text>
                <Text style={s.rowSub}>{p.code} · {tr('live Blinkit prices supported')}</Text>
              </View>
              {location.code === p.code && !activeAddressId && <Check size={18} color={t.primary} />}
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <AddressForm visible={formOpen} editing={null} onClose={() => setFormOpen(false)} />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: space.lg },
  title: { ...font.h2, color: t.text },
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.md },
  hint: { ...font.small, color: t.textMuted, lineHeight: 19 },
  pinRow: { flexDirection: 'row', gap: space.sm },
  input: {
    flex: 1, height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface,
    paddingHorizontal: space.md, ...font.body, color: t.text,
  },
  error: { ...font.small, color: t.danger },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  link: { ...font.small, color: t.primary, fontWeight: '600' },
  list: { backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, paddingHorizontal: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  divider: { borderTopWidth: 1, borderTopColor: t.border },
  rowTitle: { ...font.body, color: t.text, fontWeight: '600' },
  rowSub: { ...font.small, color: t.textMuted },
}));
