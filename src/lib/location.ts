import { tr } from '../i18n';
import * as ExpoLocation from 'expo-location';

export interface DetectedPlace {
  pincode: string;
  city: string;
  addressLine: string;
}

/** Resolve the device's current pincode/city. Throws a user-readable Error. */
export async function detectPlace(): Promise<DetectedPlace> {
  const { status } = await ExpoLocation.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error(tr('Location permission is off. You can enable it in Settings.'));

  let pos = await ExpoLocation.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000 });
  if (!pos) {
    pos = await Promise.race([
      ExpoLocation.getCurrentPositionAsync({ accuracy: ExpoLocation.Accuracy.Balanced }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 10000)),
    ]).catch(() => {
      throw new Error(tr('Couldn’t get a GPS fix. On the simulator, set Features → Location.'));
    });
  }

  const [geo] = await ExpoLocation.reverseGeocodeAsync(pos.coords);
  const pincode = (geo?.postalCode ?? '').replace(/\D/g, '').slice(0, 6);
  if (pincode.length !== 6) throw new Error(tr('Couldn’t find a pincode for this location. Enter it manually.'));
  const city = [geo.district || geo.subregion, geo.city].filter(Boolean).join(', ') || geo.region || 'Current location';
  const addressLine = [geo.streetNumber, geo.street, geo.district].filter(Boolean).join(', ');
  return { pincode, city, addressLine };
}
