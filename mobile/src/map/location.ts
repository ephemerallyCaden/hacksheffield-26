import { Accuracy, requestForegroundPermissionsAsync, watchPositionAsync } from "expo-location";
import type { LocationSource } from "./session";

/** While "Use real location" is on, the phone reports a fix at most this often, and only once it has moved this far. */
const FIX_EVERY_MS = 1000;
const FIX_EVERY_METRES = 3;

/**
 * The phone's GPS through expo-location, for "Use real location" (#326). Foreground only: `watchPositionAsync` reports
 * only while the app is in the foreground, and the app never asks for background access. A fix stays on the phone (P1).
 */
export const phoneLocation: LocationSource = {
  requestPermission: async () => (await requestForegroundPermissionsAsync()).granted,
  async watch(onFix) {
    const subscription = await watchPositionAsync(
      { accuracy: Accuracy.High, timeInterval: FIX_EVERY_MS, distanceInterval: FIX_EVERY_METRES },
      ({ coords }) => onFix({ lat: coords.latitude, lng: coords.longitude }),
      (reason) => console.warn(`map: the phone's location failed, keeping the last fix: ${reason}`),
    );
    return () => subscription.remove();
  },
};
