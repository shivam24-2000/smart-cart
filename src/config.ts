import Constants from 'expo-constants';
import { Platform } from 'react-native';

const PORT = 3001;

/**
 * Backend URL resolution:
 *  1. EXPO_PUBLIC_API_URL if set (use this for a deployed backend)
 *  2. In dev, the same machine that serves the JS bundle — works on simulators
 *     AND physical phones on the same Wi-Fi (localhost only works on a simulator)
 *  3. Android emulator / localhost fallbacks
 */
function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');

  const hostUri = Constants.expoConfig?.hostUri; // e.g. "192.168.1.33:8081"
  const host = hostUri?.split(':')[0];
  if (host && host !== 'localhost' && host !== '127.0.0.1') return `http://${host}:${PORT}`;

  if (Platform.OS === 'android') return `http://10.0.2.2:${PORT}`;
  return `http://localhost:${PORT}`;
}

export const API_BASE_URL = resolveApiUrl();

/**
 * Feature switches.
 * phoneAuth: sign in with a mobile number + SMS code, and SMS-verified numbers in
 * Edit profile. Needs the Supabase Phone provider (and an SMS provider) enabled.
 */
export const FEATURES = {
  phoneAuth: false,
} as const;
