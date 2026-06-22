/**
 * config.ts
 *
 * Central config for the SmartCart app.
 *
 * API_BASE_URL auto-selects:
 *  - iOS Simulator     → localhost works fine
 *  - Android Emulator  → 10.0.2.2 is the host machine
 *  - Physical device   → use your Mac's LAN IP
 */

import { Platform } from 'react-native';

// Your Mac's LAN IP address (detected automatically; update if it changes)
const LAN_IP = '192.168.29.146';
const PORT   = 3001;

export const API_BASE_URL: string = (() => {
  if (__DEV__) {
    if (Platform.OS === 'android') return `http://10.0.2.2:${PORT}`;
    // iOS simulator and physical device on same WiFi
    return `http://${LAN_IP}:${PORT}`;
  }
  // Production: replace with your deployed URL
  return `http://${LAN_IP}:${PORT}`;
})();
