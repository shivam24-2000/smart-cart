import { useCallback, useEffect, useState } from 'react';

/** Countdown for "Resend code" buttons. `start()` begins a new cooldown. */
export function useCooldown(seconds = 30) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  const start = useCallback(() => setLeft(seconds), [seconds]);
  return { left, ready: left <= 0, start };
}
