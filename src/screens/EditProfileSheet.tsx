import * as Haptics from 'expo-haptics';
import { BadgeCheck, Check, CircleAlert, Eye, EyeOff, Mail, Pencil, Smartphone, Sparkles, X } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, TextInputProps, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OtpStep } from '../components/Otp';
import { UserAvatar } from '../components/UserAvatar';
import type { AvatarConfig } from '../lib/avatar';
import { AvatarBuilder } from './AvatarBuilder';
import { FEATURES } from '../config';
import { toast } from '../components/Toast';
import { Button, SectionTitle } from '../components/ui';
import { friendlyAuthError } from '../lib/authErrors';
import { displayPhone, formatPhone, normalizeIndianPhone, toE164 } from '../lib/phone';
import { supabase } from '../supabase';
import { AVATAR_COLORS, toSessionUser, useUserStore, type SessionUser } from '../store/user';
import { elevation, font, makeStyles, radius, space, useTheme } from '../theme';
import { tr } from '../i18n';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function EditProfileSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const session = useUserStore((st) => st.session);
  return (
    <Modal visible={visible && !!session} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible && session ? <EditProfile user={session} onClose={onClose} /> : null}
    </Modal>
  );
}

/** Pull the latest user from Supabase into the store after a change. */
async function refreshSession(fallback?: any) {
  const { data } = await supabase.auth.getUser();
  const u = data.user ?? fallback;
  if (u) useUserStore.getState().setSession(toSessionUser(u));
}

function EditProfile({ user, onClose }: { user: SessionUser; onClose: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const [name, setName] = useState(user.name);
  const [color, setColor] = useState(user.avatarColor);
  // Without phone auth, the mobile number is just an optional, unverified profile detail
  const savedPhone = user.phone || user.legacyPhone;
  const [phone, setPhone] = useState(formatPhone(savedPhone));
  const [phoneError, setPhoneError] = useState('');
  const [nameError, setNameError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyFlow, setBusyFlow] = useState(false); // an email/phone/password flow has unsaved input
  const [builderOpen, setBuilderOpen] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);

  const saveAvatar = async (avatar: AvatarConfig | null) => {
    const { data, error } = await supabase.auth.updateUser({ data: { avatar } });
    if (error) return friendlyAuthError(error.message);
    if (data.user) useUserStore.getState().setSession(toSessionUser(data.user));
    return null;
  };
  const removeAvatar = () =>
    Alert.alert(tr('Remove avatar?'), tr('Your initial will be shown instead. You can create a new avatar any time.'), [
      { text: tr('Cancel'), style: 'cancel' },
      {
        text: tr('Remove'), style: 'destructive', onPress: async () => {
          setRemovingAvatar(true);
          const err = await saveAvatar(null);
          setRemovingAvatar(false);
          if (err) toast(err); else toast(tr('Avatar removed'));
        },
      },
    ]);

  const trimmed = name.trim();
  const phoneDigits = phone.trim() ? normalizeIndianPhone(phone) : '';
  const phoneDirty = !FEATURES.phoneAuth && (phoneDigits ?? phone) !== savedPhone;
  const detailsDirty = trimmed !== user.name || color !== user.avatarColor || phoneDirty;

  const close = () => {
    if (!detailsDirty && !busyFlow) return onClose();
    Alert.alert(tr('Discard changes?'), tr('Your edits haven’t been saved.'), [
      { text: tr('Keep editing'), style: 'cancel' },
      { text: tr('Discard'), style: 'destructive', onPress: onClose },
    ]);
  };

  const saveDetails = async () => {
    if (trimmed.length < 2) return setNameError(tr('Enter your name (at least 2 characters).'));
    if (trimmed.length > 50) return setNameError(tr('Keep it under 50 characters.'));
    if (!FEATURES.phoneAuth && phone.trim() && !phoneDigits) return setPhoneError(tr('Enter a valid 10-digit Indian mobile number.'));
    setSaving(true);
    const { data, error } = await supabase.auth.updateUser({
      data: {
        full_name: trimmed,
        avatar_color: color,
        ...(FEATURES.phoneAuth ? null : { phone_number: phoneDigits || '' }),
      },
    });
    setSaving(false);
    if (error) {
      setNameError(friendlyAuthError(error.message));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (data.user) useUserStore.getState().setSession(toSessionUser(data.user));
    useUserStore.getState().setDisplayName(trimmed);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    toast(tr('Profile updated'));
  };

  const initial = (trimmed || user.email || 'S')[0]?.toUpperCase() ?? 'S';

  return (
    <SafeAreaView style={s.screen} edges={['bottom']}>
      <View style={s.header}>
        <Pressable onPress={close} hitSlop={10} accessibilityLabel={tr('Close')}><X size={22} color={t.text} /></Pressable>
        <Text style={s.headerTitle}>{tr('Edit profile')}</Text>
        <View style={{ width: 22 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <View style={s.avatarWrap}>
            <Pressable onPress={() => setBuilderOpen(true)} accessibilityRole="button"
              accessibilityLabel={user.avatar ? tr('Edit avatar') : tr('Create avatar')}>
              <UserAvatar size={96} avatar={user.avatar} initial={initial} color={color} />
              <View style={s.avatarBadge}><Pencil size={13} color="#FFFFFF" strokeWidth={2.5} /></View>
            </Pressable>
            <View style={s.avatarActions}>
              <Button compact variant={user.avatar ? 'secondary' : 'primary'} label={user.avatar ? tr('Edit avatar') : tr('Create avatar')}
                icon={<Sparkles size={14} color={user.avatar ? t.text : t.onPrimary} />} onPress={() => setBuilderOpen(true)} />
              {user.avatar && (
                <Button compact variant="ghost" label={removingAvatar ? tr('Removing…') : tr('Use initials')} onPress={removeAvatar} disabled={removingAvatar} />
              )}
            </View>
            {!user.avatar && (
              <>
                <Text style={s.colorsLabel}>{tr('Or pick a colour for your initial')}</Text>
                <View style={s.colors}>
                  {AVATAR_COLORS.map((c) => (
                    <Pressable key={c} onPress={() => { Haptics.selectionAsync(); setColor(c); }} hitSlop={6}
                      style={[s.swatch, { backgroundColor: c }, c === color && s.swatchOn]}
                      accessibilityRole="radio" accessibilityState={{ selected: c === color }} accessibilityLabel={tr('Initial colour {n}', { n: AVATAR_COLORS.indexOf(c) + 1 })}>
                      {c === color && <Check size={14} color="#FFFFFF" strokeWidth={3} />}
                    </Pressable>
                  ))}
                </View>
              </>
            )}
          </View>

          <View style={s.card}>
            <Field label={tr('Name')} error={nameError} value={name}
              onChangeText={(v) => { setName(v); setNameError(''); }}
              autoComplete="name" textContentType="name" maxLength={50} placeholder={tr('Your name')} />
            {!FEATURES.phoneAuth && (
              <Field label={tr('Mobile number')} hint={tr('Optional')} error={phoneError} value={phone}
                onChangeText={(v) => { setPhone(v); setPhoneError(''); }}
                onBlur={() => { const d = normalizeIndianPhone(phone); if (d) setPhone(formatPhone(d)); }}
                keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="98765 43210" maxLength={16} />
            )}
            <Button label={detailsDirty ? tr('Save changes') : tr('No changes')} onPress={saveDetails} loading={saving} disabled={!detailsDirty} />
          </View>

          <SectionTitle title={FEATURES.phoneAuth ? tr('Contact') : tr('Email')}
            subtitle={FEATURES.phoneAuth ? tr('Verified details can be used to sign in') : tr('Used to sign in and to recover your account')} />
          <View style={s.card}>
            {FEATURES.phoneAuth && (
              <>
                <PhoneSection user={user} onDirty={setBusyFlow} />
                <View style={s.sep} />
              </>
            )}
            <EmailSection user={user} onDirty={setBusyFlow} />
          </View>

          {user.email ? (
            <>
              <SectionTitle title={tr('Change password')} subtitle={tr('You’ll stay signed in on this phone')} />
              <PasswordSection user={user} onDirty={setBusyFlow} />
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
      <AvatarBuilder
        visible={builderOpen}
        initial={user.avatar}
        onClose={() => setBuilderOpen(false)}
        onSave={async (cfg) => {
          const err = await saveAvatar(cfg);
          if (!err) toast(user.avatar ? tr('Avatar updated') : tr('Looking good! Avatar saved'));
          return err;
        }}
      />
    </SafeAreaView>
  );
}

// ─── Mobile number: add / change, verified by SMS code ──────────────────────
function PhoneSection({ user, onDirty }: { user: SessionUser; onDirty: (v: boolean) => void }) {
  const s = useStyles();
  const t = useTheme();
  const [mode, setMode] = useState<'view' | 'enter' | 'verify'>('view');
  const [input, setInput] = useState(formatPhone(user.legacyPhone));
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const start = () => { setMode('enter'); setError(''); onDirty(true); };
  const cancel = () => { setMode('view'); setError(''); onDirty(false); };

  const send = async () => {
    const d = normalizeIndianPhone(input);
    if (!d) return setError(tr('Enter a valid 10-digit mobile number.'));
    if (d === user.phone) return setError(tr('That’s already your number.'));
    setLoading(true);
    const { error: err } = await supabase.auth.updateUser({ phone: toE164(d) });
    setLoading(false);
    if (err) return setError(friendlyAuthError(err.message));
    setTarget(d);
    setMode('verify');
  };

  if (mode === 'verify') {
    return (
      <View style={{ gap: space.md }}>
        <Text style={s.rowLabel}>{tr('Verify mobile number')}</Text>
        <OtpStep
          channel="sms"
          sentTo={displayPhone(target)}
          backLabel={tr('Change number')}
          onBack={() => setMode('enter')}
          onResend={async () => {
            const { error: err } = await supabase.auth.resend({ type: 'phone_change', phone: toE164(target) });
            return err ? friendlyAuthError(err.message) : null;
          }}
          onVerify={async (token) => {
            const { data, error: err } = await supabase.auth.verifyOtp({ phone: toE164(target), token, type: 'phone_change' });
            if (err) return friendlyAuthError(err.message);
            await refreshSession(data.user);
            setMode('view');
            onDirty(false);
            toast(tr('Mobile number verified. You can now sign in with it'));
            return null;
          }}
        />
      </View>
    );
  }

  if (mode === 'enter') {
    return (
      <View style={{ gap: space.md }}>
        <Text style={s.rowLabel}>{user.phone ? tr('New mobile number') : tr('Add mobile number')}</Text>
        <View style={[s.phoneRow, !!error && s.inputError]}>
          <Text style={s.prefix}>+91</Text>
          <View style={s.vdiv} />
          <TextInput style={s.phoneInput} value={input} onChangeText={(v) => { setInput(v); setError(''); }}
            placeholder="98765 43210" placeholderTextColor={t.textSubtle} keyboardType="phone-pad"
            textContentType="telephoneNumber" autoComplete="tel" maxLength={14} autoFocus onSubmitEditing={send}
            accessibilityLabel={tr('Mobile number')} />
        </View>
        {error ? <Text style={s.error}>{error}</Text> : <Text style={s.note}>{tr('We’ll text a 6-digit code to confirm it’s yours.')}</Text>}
        <View style={s.btnRow}>
          <Button variant="secondary" label={tr('Cancel')} onPress={cancel} style={{ flex: 1 }} />
          <Button label={tr('Send code')} onPress={send} loading={loading} disabled={!normalizeIndianPhone(input)} style={{ flex: 1.4 }} />
        </View>
      </View>
    );
  }

  return (
    <ContactRow
      icon={<Smartphone size={18} color={t.textMuted} />}
      label={tr('Mobile number')}
      value={user.phone ? displayPhone(user.phone) : user.legacyPhone ? `${displayPhone(user.legacyPhone)} (${tr('not verified')})` : tr('Not added')}
      verified={user.phoneVerified}
      showStatus={!!user.phone || !!user.legacyPhone}
      actionLabel={user.phone ? tr('Change') : user.legacyPhone ? tr('Verify') : tr('Add')}
      onAction={start}
      pending={user.pendingPhone ? tr('Waiting for the code sent to {phone}', { phone: displayPhone(user.pendingPhone) }) : null}
    />
  );
}

// ─── Email: add / change, confirmed by emailed code ────────────────────────
function EmailSection({ user, onDirty }: { user: SessionUser; onDirty: (v: boolean) => void }) {
  const s = useStyles();
  const t = useTheme();
  const [mode, setMode] = useState<'view' | 'enter' | 'verify'>('view');
  const [input, setInput] = useState('');
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const start = () => { setMode('enter'); setInput(''); setError(''); onDirty(true); };
  const cancel = () => { setMode('view'); setError(''); onDirty(false); };

  const send = async () => {
    const e = input.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) return setError(tr('Enter a valid email address.'));
    if (e === user.email.toLowerCase()) return setError(tr('That’s already your email.'));
    setLoading(true);
    const { error: err } = await supabase.auth.updateUser({ email: e });
    setLoading(false);
    if (err) return setError(friendlyAuthError(err.message));
    setTarget(e);
    setMode('verify');
  };

  if (mode === 'verify') {
    return (
      <View style={{ gap: space.md }}>
        <Text style={s.rowLabel}>{tr('Verify email')}</Text>
        <OtpStep
          channel="email"
          sentTo={target}
          backLabel={tr('Use a different email')}
          onBack={() => setMode('enter')}
          onResend={async () => {
            const { error: err } = await supabase.auth.resend({ type: 'email_change', email: target });
            return err ? friendlyAuthError(err.message) : null;
          }}
          onVerify={async (token) => {
            const { data, error: err } = await supabase.auth.verifyOtp({ email: target, token, type: 'email_change' });
            if (err) return friendlyAuthError(err.message);
            await refreshSession(data.user);
            setMode('view');
            onDirty(false);
            // With Supabase's "secure email change", the old address must confirm too
            const stillPending = !!(await supabase.auth.getUser()).data.user?.new_email;
            toast(stillPending ? tr('Confirmed. Now confirm from your old email too') : tr('Email verified'));
            return null;
          }}
        />
      </View>
    );
  }

  if (mode === 'enter') {
    return (
      <View style={{ gap: space.md }}>
        <Text style={s.rowLabel}>{user.email ? tr('New email') : tr('Add email')}</Text>
        <TextInput style={[s.input, !!error && s.inputError]} value={input} onChangeText={(v) => { setInput(v); setError(''); }}
          placeholder="you@example.com" placeholderTextColor={t.textSubtle} keyboardType="email-address"
          autoCapitalize="none" autoComplete="email" textContentType="emailAddress" autoFocus onSubmitEditing={send}
          accessibilityLabel={tr('Email')} />
        {error ? <Text style={s.error}>{error}</Text> : <Text style={s.note}>{tr('We’ll email a 6-digit code to confirm it’s yours.')}</Text>}
        <View style={s.btnRow}>
          <Button variant="secondary" label={tr('Cancel')} onPress={cancel} style={{ flex: 1 }} />
          <Button label={tr('Send code')} onPress={send} loading={loading} disabled={!EMAIL_RE.test(input.trim())} style={{ flex: 1.4 }} />
        </View>
      </View>
    );
  }

  return (
    <ContactRow
      icon={<Mail size={18} color={t.textMuted} />}
      label={tr('Email')}
      value={user.email || tr('Not added')}
      verified={user.emailVerified}
      showStatus={!!user.email}
      actionLabel={user.email ? tr('Change') : tr('Add')}
      onAction={start}
      pending={user.pendingEmail ? tr('Waiting for you to confirm {email}', { email: user.pendingEmail }) : null}
    />
  );
}

function ContactRow({ icon, label, value, verified, showStatus, actionLabel, onAction, pending }: {
  icon: React.ReactNode; label: string; value: string; verified: boolean; showStatus: boolean;
  actionLabel: string; onAction: () => void; pending: string | null;
}) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <View style={s.contactRow}>
        {icon}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.rowLabel}>{label}</Text>
          <Text style={s.rowValue} numberOfLines={1}>{value}</Text>
        </View>
        <Pressable onPress={onAction} hitSlop={8} style={s.actionBtn} accessibilityRole="button" accessibilityLabel={`${actionLabel} ${label}`}>
          <Text style={s.actionText}>{actionLabel}</Text>
        </Pressable>
      </View>
      {showStatus && (
        verified ? (
          <View style={[s.status, s.statusOk]}>
            <BadgeCheck size={13} color={t.primary} /><Text style={[s.statusText, { color: t.primary }]}>{tr('Verified')}</Text>
          </View>
        ) : (
          <View style={[s.status, s.statusWarn]}>
            <CircleAlert size={13} color={t.warning} /><Text style={[s.statusText, { color: t.warning }]}>{tr('Not verified')}</Text>
          </View>
        )
      )}
      {pending ? <Text style={s.pendingText}>{pending}</Text> : null}
    </View>
  );
}

// ─── Password (email accounts) ─────────────────────────────────────────────
function PasswordSection({ user, onDirty }: { user: SessionUser; onDirty: (v: boolean) => void }) {
  const s = useStyles();
  const t = useTheme();
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dirty = !!(currentPw || newPw || confirmPw);

  const set = (fn: (v: string) => void) => (v: string) => { fn(v); setError(''); onDirty(true); };

  const change = async () => {
    setError('');
    if (!currentPw) return setError(tr('Enter your current password.'));
    if (newPw.length < 6) return setError(tr('New password must be at least 6 characters.'));
    if (newPw === currentPw) return setError(tr('Choose a password different from your current one.'));
    if (newPw !== confirmPw) return setError(tr('The new passwords don’t match.'));
    setBusy(true);
    // Re-check the current password so an unlocked phone isn't enough to take over the account
    const check = await supabase.auth.signInWithPassword({ email: user.email, password: currentPw });
    if (check.error) {
      setBusy(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return setError(tr('Your current password is incorrect.'));
    }
    const { error: err } = await supabase.auth.updateUser({ password: newPw });
    setBusy(false);
    if (err) return setError(friendlyAuthError(err.message));
    setCurrentPw(''); setNewPw(''); setConfirmPw(''); onDirty(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    toast(tr('Password changed'));
  };

  return (
    <View style={s.card}>
      <Field label={tr('Current password')} value={currentPw} onChangeText={set(setCurrentPw)}
        secureTextEntry={!show} textContentType="password" autoComplete="current-password" />
      <Field label={tr('New password')} hint={tr('At least 6 characters')} value={newPw} onChangeText={set(setNewPw)}
        secureTextEntry={!show} textContentType="newPassword" autoComplete="new-password" />
      <Field label={tr('Confirm new password')} value={confirmPw} onChangeText={set(setConfirmPw)}
        secureTextEntry={!show} textContentType="newPassword" autoComplete="new-password" onSubmitEditing={change} />
      <Pressable onPress={() => setShow((v) => !v)} style={s.showPw} hitSlop={8} accessibilityRole="button">
        {show ? <EyeOff size={16} color={t.textMuted} /> : <Eye size={16} color={t.textMuted} />}
        <Text style={s.showPwText}>{show ? tr('Hide passwords') : tr('Show passwords')}</Text>
      </Pressable>
      {error ? <Text style={s.error}>{error}</Text> : null}
      <Button variant="secondary" label={tr('Change password')} onPress={change} loading={busy} disabled={!dirty} />
    </View>
  );
}

function Field({ label, hint, error, ...input }: TextInputProps & { label: string; hint?: string; error?: string }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <View style={s.labelRow}>
        <Text style={s.label}>{label}</Text>
        {hint ? <Text style={s.hint}>{hint}</Text> : null}
      </View>
      <TextInput {...input} style={[s.input, !!error && s.inputError]} placeholderTextColor={t.textSubtle} accessibilityLabel={label} />
      {error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingVertical: space.md },
  headerTitle: { ...font.h3, color: t.text },
  content: { padding: space.lg, paddingTop: space.sm, paddingBottom: space.xxl },
  avatarWrap: { alignItems: 'center', gap: space.md, marginBottom: space.xl },
  avatarBadge: {
    position: 'absolute', right: 0, bottom: 0, width: 30, height: 30, borderRadius: 15, backgroundColor: t.primary,
    alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: t.bg,
  },
  avatarActions: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  colorsLabel: { fontSize: 12, fontWeight: '600', color: t.textMuted },
  avatar: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', ...elevation(t, 2) },
  avatarText: { fontSize: 36, fontWeight: '800', color: '#FFFFFF' },
  colors: { flexDirection: 'row', gap: 10 },
  swatch: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  swatchOn: { borderWidth: 3, borderColor: t.surface, ...elevation(t, 2) },
  card: {
    backgroundColor: t.surface, borderRadius: radius.lg, padding: space.lg, gap: space.lg,
    borderWidth: t.dark ? 1 : 0, borderColor: t.border, ...elevation(t, 1),
  },
  sep: { height: 1, backgroundColor: t.border },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontSize: 13, fontWeight: '700', color: t.textMuted },
  hint: { fontSize: 12, fontWeight: '500', color: t.textSubtle },
  input: {
    height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: t.border, backgroundColor: t.bg,
    paddingHorizontal: space.md, fontSize: 15, fontWeight: '500', color: t.text,
  },
  inputError: { borderColor: t.danger },
  error: { fontSize: 13, fontWeight: '600', color: t.danger },
  note: { fontSize: 12, fontWeight: '500', color: t.textMuted },
  btnRow: { flexDirection: 'row', gap: space.sm },
  phoneRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: radius.md, borderWidth: 1,
    borderColor: t.border, backgroundColor: t.bg, paddingHorizontal: space.md,
  },
  prefix: { fontSize: 16, fontWeight: '700', color: t.text },
  vdiv: { width: 1, height: 22, backgroundColor: t.border },
  phoneInput: { flex: 1, fontSize: 16, fontWeight: '600', color: t.text, paddingVertical: 0 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowLabel: { fontSize: 12, fontWeight: '700', color: t.textMuted },
  rowValue: { fontSize: 15, fontWeight: '600', color: t.text },
  actionBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: t.primarySoft },
  actionText: { fontSize: 13, fontWeight: '800', color: t.primary },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginLeft: 30, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  statusOk: { backgroundColor: t.primarySoft },
  statusWarn: { backgroundColor: t.warningSoft },
  statusText: { fontSize: 11, fontWeight: '800' },
  pendingText: { fontSize: 12, fontWeight: '600', color: t.warning, marginLeft: 30 },
  showPw: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  showPwText: { fontSize: 13, fontWeight: '600', color: t.textMuted },
}));
