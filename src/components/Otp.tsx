import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useCooldown } from '../lib/useCooldown';
import { makeStyles, radius, space, useTheme } from '../theme';
import { Button } from './ui';
import { tr } from '../i18n';

const LENGTH = 6;

/**
 * Six boxes backed by one hidden TextInput, so SMS autofill (iOS "From Messages",
 * Android SMS retriever), paste and backspace all behave like a single field.
 */
export function OtpInput({ value, onChange, onComplete, error, autoFocus = true }: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (code: string) => void;
  error?: boolean;
  autoFocus?: boolean;
}) {
  const s = useStyles();
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);

  const handle = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, LENGTH);
    onChange(digits);
    if (digits.length === LENGTH) onComplete?.(digits);
  };

  return (
    <Pressable onPress={() => ref.current?.focus()} style={s.otpRow} accessibilityLabel={tr('Verification code')}>
      {Array.from({ length: LENGTH }).map((_, i) => {
        const active = focused && (i === value.length || (i === LENGTH - 1 && value.length === LENGTH));
        return (
          <View key={i} style={[s.box, !!value[i] && s.boxFilled, active && s.boxActive, error && s.boxError]}>
            <Text style={s.digit}>{value[i] ?? ''}</Text>
          </View>
        );
      })}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={handle}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
        maxLength={LENGTH}
        autoFocus={autoFocus}
        caretHidden
        style={s.hiddenInput}
        accessibilityLabel={tr('Enter the 6-digit code')}
      />
    </Pressable>
  );
}

/** Complete "enter the code we sent" step: boxes, verify, resend with countdown, go back. */
export function OtpStep({ sentTo, channel, onVerify, onResend, onBack, backLabel }: {
  sentTo: string;
  channel: 'sms' | 'email';
  /** Return an error message, or null on success. */
  onVerify: (code: string) => Promise<string | null>;
  onResend: () => Promise<string | null>;
  onBack: () => void;
  backLabel: string;
}) {
  const s = useStyles();
  const t = useTheme();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown(30);

  useEffect(() => { cooldown.start(); }, []); // a code was just sent

  const verify = async (c = code) => {
    if (c.length !== LENGTH || busy) return;
    setBusy(true);
    setError('');
    const err = await onVerify(c);
    setBusy(false);
    if (err) {
      setError(err);
      setCode('');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const resend = async () => {
    setError('');
    setInfo('');
    const err = await onResend();
    if (err) return setError(err);
    cooldown.start();
    setCode('');
    setInfo(channel === 'sms' ? tr('New code sent by SMS.') : tr('New code sent. Check your inbox and spam folder.'));
  };

  return (
    <View style={{ gap: space.md }}>
      <Text style={s.sent}>
        {channel === 'sms' ? tr('Enter the 6-digit code we texted to') : tr('Enter the 6-digit code we emailed to')} <Text style={s.sentTo}>{sentTo}</Text>
      </Text>
      <OtpInput value={code} onChange={(v) => { setCode(v); setError(''); }} onComplete={verify} error={!!error} />
      {error ? <Text style={s.error}>{error}</Text> : null}
      {info ? <Text style={s.info}>{info}</Text> : null}
      <Button label={tr('Verify')} onPress={() => verify()} loading={busy} disabled={code.length !== LENGTH} />
      <View style={s.footRow}>
        <Pressable onPress={onBack} hitSlop={8} accessibilityRole="button">
          <Text style={s.link}>{backLabel}</Text>
        </Pressable>
        {cooldown.ready ? (
          <Pressable onPress={resend} hitSlop={8} accessibilityRole="button">
            <Text style={s.link}>{tr('Resend code')}</Text>
          </Pressable>
        ) : (
          <Text style={[s.muted, { color: t.textSubtle }]}>{tr('Resend in {time}', { time: `0:${String(cooldown.left).padStart(2, '0')}` })}</Text>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  otpRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  box: {
    flex: 1, height: 54, maxWidth: 52, borderRadius: radius.md, borderWidth: 1.5, borderColor: t.border,
    backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center',
  },
  boxFilled: { borderColor: t.textSubtle },
  boxActive: { borderColor: t.primary, borderWidth: 2 },
  boxError: { borderColor: t.danger },
  digit: { fontSize: 22, fontWeight: '800', color: t.text },
  hiddenInput: { position: 'absolute', width: '100%', height: '100%', opacity: 0.011, color: 'transparent' },
  sent: { fontSize: 14, fontWeight: '500', color: t.textMuted, lineHeight: 20 },
  sentTo: { color: t.text, fontWeight: '700' },
  error: { fontSize: 13, fontWeight: '600', color: t.danger },
  info: { fontSize: 13, fontWeight: '600', color: t.primary },
  footRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { fontSize: 13, fontWeight: '700', color: t.primary },
  muted: { fontSize: 13, fontWeight: '600' },
}));
