export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Ask Unsplash for a smaller image; other hosts are returned unchanged. */
export function sizedImage(url: string, width: number) {
  if (!url.includes('images.unsplash.com')) return url;
  return url.replace(/([?&])w=\d+/, `$1w=${width}`);
}

export function timeAgo(ts: number | string) {
  const s = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
