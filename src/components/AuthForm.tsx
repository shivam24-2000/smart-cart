import * as Haptics from 'expo-haptics';
import { Eye, EyeOff, Mail, Smartphone } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { FEATURES } from '../config';
import { friendlyAuthError } from '../lib/authErrors';
import { displayPhone, normalizeIndianPhone, toE164 } from '../lib/phone';
import { supabase } from '../supabase';
import { makeStyles, radius, space, useTheme } from '../theme';
import { OtpStep } from './Otp';
import { toast } from './Toast';
import { Button, Segmented } from './ui';
import { tr } from '../i18n';

type Method = 'phone' | 'email';
type Step =
  | { kind: 'form' }
  | { kind: 'verify-phone'; phone: string }        // 10 digits
  | { kind: 'verify-email'; email: string };       // signup confirmation

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function AuthForm() {
  const [method, setMethod] = useState<Method>(FEATURES.phoneAuth ? 'phone' : 'email');
  const [step, setStep] = useState<Step>({ kind: 'form' });

  if (step.kind === 'verify-phone') {
    return (
      <OtpStep
        channel="sms"
        sentTo={displayPhone(step.phone)}
        backLabel={tr('Change number')}
        onBack={() => setStep({ kind: 'form' })}
        onResend={async () => {
          const { error } = await supabase.auth.signInWithOtp({ phone: toE164(step.phone) });
          return error ? friendlyAuthError(error.message) : null;
        }}
        onVerify={async (token) => {
          const { error } = await supabase.auth.verifyOtp({ phone: toE164(step.phone), token, type: 'sms' });
          if (error) return friendlyAuthError(error.message);
          toast(tr('Signed in'));
          return null; // the auth listener in App picks up the new session
        }}
      />
    );
  }

  if (step.kind === 'verify-email') {
    return (
      <OtpStep
        channel="email"
        sentTo={step.email}
        backLabel={tr('Back to sign in')}
        onBack={() => setStep({ kind: 'form' })}
        onResend={async () => {
          const { error } = await supabase.auth.resend({ type: 'signup', email: step.email });
          return error ? friendlyAuthError(error.message) : null;
        }}
        onVerify={async (token) => {
          const { error } = await supabase.auth.verifyOtp({ email: step.email, token, type: 'signup' });
          if (error) return friendlyAuthError(error.message);
          toast(tr('Email verified. You’re signed in'));
          return null;
        }}
      />
    );
  }

  if (!FEATURES.phoneAuth) {
    return <EmailForm onNeedsVerification={(email) => setStep({ kind: 'verify-email', email })} />;
  }

  return (
    <View style={{ gap: space.md }}>
      <Segmented
        value={method}
        onChange={setMethod}
        options={[{ value: 'phone', label: tr('Mobile number') }, { value: 'email', label: tr('Email') }]}
      />
      {method === 'phone'
        ? <PhoneForm onCodeSent={(phone) => setStep({ kind: 'verify-phone', phone })} />
        : <EmailForm onNeedsVerification={(email) => setStep({ kind: 'verify-email', email })} />}
    </View>
  );
}

// ─── Mobile number + OTP ───────────────────────────────────────────────────
function PhoneForm({ onCodeSent }: { onCodeSent: (tenDigits: string) => void }) {
  const s = useStyles();
  const t = useTheme();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const digits = normalizeIndianPhone(phone);

  const send = async () => {
    setError('');
    if (!digits) return setError(tr('Enter a valid 10-digit mobile number.'));
    setLoading(true);
    // Creates the account on first login; existing accounts with this verified number sign in
    const { error: err } = await supabase.auth.signInWithOtp({ phone: toE164(digits) });
    setLoading(false);
    if (err) {
      setError(friendlyAuthError(err.message));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    onCodeSent(digits);
  };

  return (
    <View style={{ gap: space.md }}>
      <View style={[s.phoneRow, !!error && s.inputError]}>
        <Smartphone size={18} color={t.textMuted} />
        <Text style={s.prefix}>+91</Text>
        <View style={s.divider} />
        <TextInput
          style={s.phoneInput}
          value={phone}
          onChangeText={(v) => { setPhone(v); setError(''); }}
          placeholder="98765 43210"
          placeholderTextColor={t.textSubtle}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          maxLength={14}
          onSubmitEditing={send}
          accessibilityLabel={tr('Mobile number')}
        />
      </View>
      {error ? <Text style={s.error}>{error}</Text> : <Text style={s.hint}>{tr('We’ll text you a 6-digit code. New here? This creates your account.')}</Text>}
      <Button label={tr('Send code')} onPress={send} loading={loading} disabled={!digits} />
    </View>
  );
}

// ─── Email + password (with code verification on sign-up) ──────────────────
function EmailForm({ onNeedsVerification }: { onNeedsVerification: (email: string) => void }) {
  const s = useStyles();
  const t = useTheme();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError('');
    const e = email.trim();
    if (!e || !password || (mode === 'signup' && !name.trim())) return setError(tr('Please fill in all fields.'));
    if (!EMAIL_RE.test(e)) return setError(tr('Enter a valid email address.'));
    if (mode === 'signup' && password.length < 6) return setError(tr('Use at least 6 characters for your password.'));
    setLoading(true);

    if (mode === 'signup') {
      const { data, error: err } = await supabase.auth.signUp({ email: e, password, options: { data: { full_name: name.trim() } } });
      setLoading(false);
      if (err) return fail(err.message);
      if (!data.session) onNeedsVerification(e); // email confirmation is on: verify with the code
      return;
    }

    const { error: err } = await supabase.auth.signInWithPassword({ email: e, password });
    if (err && err.message.toLowerCase().includes('email not confirmed')) {
      // Signed up earlier but never verified: send a fresh code and go straight to the code step
      await supabase.auth.resend({ type: 'signup', email: e });
      setLoading(false);
      onNeedsVerification(e);
      return;
    }
    setLoading(false);
    if (err) return fail(err.message);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const fail = (msg: string) => {
    setError(friendlyAuthError(msg));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  };

  return (
    <View style={{ gap: space.md }}>
      <View style={s.modeRow}>
        {(['signin', 'signup'] as const).map((m) => (
          <Pressable key={m} onPress={() => { setMode(m); setError(''); }} hitSlop={6} accessibilityRole="button" accessibilityState={{ selected: mode === m }}>
            <Text style={[s.modeText, mode === m && s.modeTextOn]}>{m === 'signin' ? tr('Sign in') : tr('Create account')}</Text>
          </Pressable>
        ))}
      </View>
      {mode === 'signup' && (
        <TextInput style={s.input} placeholder={tr('Your name')} placeholderTextColor={t.textSubtle}
          value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
      )}
      <View style={s.iconInput}>
        <Mail size={18} color={t.textMuted} />
        <TextInput style={s.flexInput} placeholder={tr('Email')} placeholderTextColor={t.textSubtle}
          value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address"
          autoComplete="email" textContentType="emailAddress" accessibilityLabel={tr('Email')} />
      </View>
      <View>
        <TextInput style={[s.input, { paddingRight: 44 }]} placeholder={tr('Password')} placeholderTextColor={t.textSubtle}
          value={password} onChangeText={setPassword} secureTextEntry={!showPw}
          textContentType={mode === 'signup' ? 'newPassword' : 'password'} onSubmitEditing={submit} accessibilityLabel={tr('Password')} />
        <Pressable style={s.eye} onPress={() => setShowPw((v) => !v)} hitSlop={10}
          accessibilityLabel={showPw ? tr('Hide password') : tr('Show password')}>
          {showPw ? <EyeOff size={18} color={t.textMuted} /> : <Eye size={18} color={t.textMuted} />}
        </Pressable>
      </View>
      {error ? <Text style={s.error}>{error}</Text> : null}
      {mode === 'signup' && !error ? <Text style={s.hint}>{tr('We’ll email you a code to verify your address.')}</Text> : null}
      <Button label={mode === 'signin' ? tr('Sign in') : tr('Create account')} onPress={submit} loading={loading} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  input: {
    height: 50, borderRadius: radius.md, borderWidth: 1, borderColor: t.border, backgroundColor: t.bg,
    paddingHorizontal: space.md, fontSize: 15, fontWeight: '500', color: t.text,
  },
  iconInput: {
    flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderRadius: radius.md, borderWidth: 1,
    borderColor: t.border, backgroundColor: t.bg, paddingHorizontal: space.md,
  },
  flexInput: { flex: 1, fontSize: 15, fontWeight: '500', color: t.text, paddingVertical: 0 },
  phoneRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, height: 54, borderRadius: radius.md, borderWidth: 1,
    borderColor: t.border, backgroundColor: t.bg, paddingHorizontal: space.md,
  },
  prefix: { fontSize: 16, fontWeight: '700', color: t.text },
  divider: { width: 1, height: 24, backgroundColor: t.border },
  phoneInput: { flex: 1, fontSize: 17, fontWeight: '600', color: t.text, letterSpacing: 0.5, paddingVertical: 0 },
  inputError: { borderColor: t.danger },
  eye: { position: 'absolute', right: 14, top: 16 },
  modeRow: { flexDirection: 'row', gap: space.lg },
  modeText: { fontSize: 14, fontWeight: '600', color: t.textSubtle },
  modeTextOn: { color: t.text, fontWeight: '800', textDecorationLine: 'underline' },
  error: { fontSize: 13, fontWeight: '600', color: t.danger },
  hint: { fontSize: 12, fontWeight: '500', color: t.textMuted, lineHeight: 17 },
}));
