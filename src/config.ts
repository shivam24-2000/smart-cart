import { Platform } from 'react-native';

// Your Mac's LAN IP address
const LAN_IP = '192.168.1.33';
const PORT   = 3001;

export const API_BASE_URL: string = (() => {
  if (__DEV__) {
    if (Platform.OS === 'android') return `http://10.0.2.2:${PORT}`;
    // iOS Simulator can access backend via localhost directly
    if (Platform.OS === 'ios') return `http://localhost:${PORT}`;
    return `http://localhost:${PORT}`;
  }
  // Production: replace with your deployed URL
  return `http://${LAN_IP}:${PORT}`;
})();

