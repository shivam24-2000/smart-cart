import { tr } from '../i18n';
import { useUserStore } from '../store/user';

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Ask Unsplash for a smaller image; other hosts are returned unchanged. */
export function sizedImage(url: string, width: number) {
  if (!url.includes('images.unsplash.com')) return url;
  return url.replace(/([?&])w=\d+/, `$1w=${width}`);
}

export function timeAgo(ts: number | string) {
  const s = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 1000));
  if (s < 60) return tr('just now');
  if (s < 3600) return tr('{n} min ago', { n: Math.floor(s / 60) });
  if (s < 86400) return tr('{n} h ago', { n: Math.floor(s / 3600) });
  const lang = useUserStore.getState().language;
  try {
    return new Date(ts).toLocaleDateString(`${lang}-IN`, { day: 'numeric', month: 'short' });
  } catch {
    return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }
}

/** "12 mins" / "10-15 mins" from the backend → translated; anything else passes through. */
export function formatEta(eta: string) {
  const m = /^(\d+(?:\s*-\s*\d+)?)\s*mins?$/i.exec(eta.trim());
  return m ? tr('{n} mins', { n: m[1].replace(/\s/g, '') }) : eta;
}
