import { tr } from '../i18n';

/** Turn Supabase auth errors into messages people can act on. */
export function friendlyAuthError(message: string | undefined | null): string {
  const m = String(message ?? '').toLowerCase();
  if (!m) return tr('Something went wrong. Please try again.');
  if (m.includes('expired') || (m.includes('invalid') && (m.includes('token') || m.includes('otp'))))
    return tr('That code is wrong or has expired. Check it, or tap “Resend code”.');
  if (m.includes('phone') && (m.includes('provider') || m.includes('disabled') || m.includes('unsupported')))
    return tr('Mobile number login isn’t switched on yet. Use email for now.');
  if (m.includes('sms') && m.includes('send')) return tr('We couldn’t send the SMS. Check the number and try again.');
  if (m.includes('invalid login credentials')) return tr('Email or password is incorrect.');
  if (m.includes('email not confirmed')) return tr('Please verify your email first.');
  if (m.includes('already') && m.includes('registered')) return tr('That email or number is already used by another account.');
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes'))
    return tr('Too many attempts. Please wait a minute and try again.');
  if (m.includes('network') || m.includes('fetch')) return tr('No internet connection. Check your network and try again.');
  if (m.includes('reauthentication')) return tr('For security, sign out and sign in again, then retry.');
  if (m.includes('password') && m.includes('characters')) return tr('Use at least 6 characters for your password.');
  return tr(message!);
}
