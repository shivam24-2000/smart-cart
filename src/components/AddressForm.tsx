import { LocateFixed, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { detectPlace } from '../lib/location';
import { useUserStore } from '../store/user';
import { font, makeStyles, radius, space, useTheme } from '../theme';
import type { SavedAddress } from '../types';
import { Button, Segmented } from './ui';
import { tr } from '../i18n';

interface Props {
  visible: boolean;
  editing: SavedAddress | null;
  onClose: () => void;
}

export function AddressForm({ visible, editing, onClose }: Props) {
  const s = useStyles();
  const t = useTheme();
  const [label, setLabel] = useState<SavedAddress['label']>('Home');
  const [line, setLine] = useState('');
  const [pincode, setPincode] = useState('');
  const [city, setCity] = useState('');
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setLabel(editing?.label ?? 'Home');
    setLine(editing?.addressLine ?? '');
    setPincode(editing?.pincode ?? '');
    setCity(editing?.city ?? '');
    setError('');
  }, [visible, editing]);

  const useGps = async () => {
    setLocating(true);
    setError('');
    try {
      const place = await detectPlace();
      setPincode(place.pincode);
      setCity(place.city);
      if (!line.trim() && place.addressLine) setLine(place.addressLine);
    } catch (e: any) {
      setError(e?.message ?? tr('Couldn’t detect your location.'));
    } finally {
      setLocating(false);
    }
  };

  const save = () => {
    if (!line.trim()) return setError(tr('Enter your address.'));
    if (!/^\d{6}$/.test(pincode)) return setError(tr('Pincode must be 6 digits.'));
    if (!city.trim()) return setError(tr('Enter your area or city.'));
    useUserStore.getState().saveAddress({ id: editing?.id, label, addressLine: line, pincode, city: city.trim() });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={s.screen} edges={['bottom']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={s.header}>
            <Text style={s.title}>{editing ? tr('Edit address') : tr('New address')}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={tr('Close')}><X size={22} color={t.text} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
            <Button variant="secondary" label={locating ? tr('Locating…') : tr('Use my current location')} loading={locating}
              icon={<LocateFixed size={18} color={t.text} />} onPress={useGps} />
            <Segmented value={label} onChange={setLabel}
              options={[{ value: 'Home', label: tr('Home') }, { value: 'Work', label: tr('Work') }, { value: 'Other', label: tr('Other') }]} />
            <Field label={tr('Address')}>
              <TextInput style={[s.input, { height: 72, paddingTop: 12 }]} multiline value={line} onChangeText={setLine}
                placeholder={tr('Flat, building, street')} placeholderTextColor={t.textSubtle} />
            </Field>
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <Field label={tr('Pincode')} style={{ flex: 1 }}>
                <TextInput style={s.input} value={pincode} keyboardType="number-pad" maxLength={6}
                  onChangeText={(v) => setPincode(v.replace(/\D/g, ''))} placeholder="560001" placeholderTextColor={t.textSubtle} />
              </Field>
              <Field label={tr('Area / city')} style={{ flex: 1.6 }}>
                <TextInput style={s.input} value={city} onChangeText={setCity} placeholder="Koramangala, Bengaluru" placeholderTextColor={t.textSubtle} />
              </Field>
            </View>
            {error ? <Text style={s.error}>{error}</Text> : null}
          </ScrollView>
          <View style={s.footer}><Button label={tr('Save address')} onPress={save} /></View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

function Field({ label, children, style }: { label: string; children: React.ReactNode; style?: object }) {
  const s = useStyles();
  return (
    <View style={[{ gap: 6 }, style]}>
      <Text style={s.label}>{label}</Text>
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: space.lg },
  title: { ...font.h2, color: t.text },
  content: { paddingHorizontal: space.lg, gap: space.lg },
  label: { ...font.small, color: t.textMuted, fontWeight: '600' },
  input: {
    height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface,
    paddingHorizontal: space.md, ...font.body, color: t.text,
  },
  error: { ...font.small, color: t.danger },
  footer: { padding: space.lg },
}));
