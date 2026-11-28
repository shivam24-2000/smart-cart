/** Indian mobile numbers: we store 10 digits and talk to Supabase in E.164 (+91…). */

/** Accepts "98765 43210", "+91 98765-43210", "09876543210", "919876543210". Returns 10 digits or null. */
export function normalizeIndianPhone(input: string | null | undefined): string | null {
  let d = String(input ?? '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

export const toE164 = (tenDigits: string) => `+91${tenDigits}`;

export const formatPhone = (tenDigits: string) =>
  tenDigits.length === 10 ? `${tenDigits.slice(0, 5)} ${tenDigits.slice(5)}` : tenDigits;

/** "+91 98765 43210" for display; masks the middle when `mask` is set ("+91 98•••• •210"). */
export function displayPhone(tenDigits: string, mask = false) {
  if (tenDigits.length !== 10) return tenDigits;
  if (!mask) return `+91 ${formatPhone(tenDigits)}`;
  return `+91 ${tenDigits.slice(0, 2)}••• ••${tenDigits.slice(7)}`;
}
