import React, { useEffect, useState } from "react";
import { isARSupportedOnDevice } from "@reactvision/react-viro";
import { Button, Linking, Modal, PermissionsAndroid, StyleSheet, Switch, Text, View } from "react-native";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";
import { ItemCategory } from "../../contracts/item-category";
import { DemoMarkerSection } from "./DemoMarkerSection";
import { describeDeviceId, readDeviceId, type KeyValueStore } from "./identity";
import { DEMO_ROUTES } from "./map/demo-routes";
import { describePermissions } from "./permissions";
import { KitPreview } from "./ui/KitPreview";
import { UiText } from "./ui/Text";
import { space } from "./ui/theme";

const exampleCategory = ItemCategory.parse("heritage-building");
const serverUrl = process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000";
const { CAMERA, ACCESS_COARSE_LOCATION, ACCESS_FINE_LOCATION } = PermissionsAndroid.PERMISSIONS;

type Props = {
  /** The store the API's identity headers read the device id from (#455). */
  store: KeyValueStore;
  /** "Use real location" (#326): the map follows the phone's location instead of the simulated walk. */
  realLocation: boolean;
  /** Why real location could not start, such as access refused. */
  locationError: string | null;
  onRealLocation: (on: boolean) => void;
  /** The demo route "Simulate walk" follows (#435), by id; null for the default walk. */
  route: string | null;
  onRoute: (id: string | null) => void;
  /** "Go to the Cathedral": the player onto that route's destination, and AR opens there. */
  onGoTo: (id: string) => void;
  /** While a walk runs, the walk can't change and the player can't be moved. */
  walking: boolean;
};

/**
 * The scaffold's server, permission and ARCore checks (#9), the UI kit preview (#39), the "Use real location" toggle
 * (#326), the demo routes (#435) and the device id to seed the demo phone with (#455), shown on the map screen.
 */
export function DebugPanel({ store, realLocation, locationError, onRealLocation, route, onRoute, onGoTo, walking }: Props) {
  const [connection, setConnection] = useState("Server connection has not been checked.");
  const [checking, setChecking] = useState(false);
  const [permissions, setPermissions] = useState("Camera and location access have not been checked.");
  const [ar, setAr] = useState("ARCore availability has not been checked.");
  const [kitPreview, setKitPreview] = useState(false);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const chosen = DEMO_ROUTES.find(({ id }) => id === route);

  useEffect(() => {
    void readDeviceId(store).then(setDeviceId, () => console.warn("Debug could not read the device id"));
  }, [store]);

  async function checkServer() {
    setChecking(true);
    setConnection("Checking server connection...");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const response = await fetch(new URL("/api/ping", serverUrl).toString(), { signal: controller.signal });
      const reachable = response.ok && (await response.json()).ok === "pong";
      setConnection(reachable ? "Server responded." : "The server did not return the expected response.");
    } catch {
      setConnection("Could not reach the server. Check that it is running and that ADB reverse is active.");
    } finally {
      clearTimeout(timeout);
      setChecking(false);
    }
  }

  async function requestPermissions() {
    try {
      const result = await PermissionsAndroid.requestMultiple([CAMERA, ACCESS_COARSE_LOCATION, ACCESS_FINE_LOCATION]);
      setPermissions(describePermissions({
        camera: result[CAMERA],
        fineLocation: result[ACCESS_FINE_LOCATION],
        coarseLocation: result[ACCESS_COARSE_LOCATION],
      }));
    } catch {
      setPermissions("Could not request camera and location access.");
    }

    try {
      const support = await isARSupportedOnDevice();
      setAr(support.isARSupported ? "ARCore supported." : "ARCore support could not be confirmed.");
    } catch {
      setAr("Could not check ARCore availability.");
    }
  }

  return (
    <View style={styles.panel}>
      <Text style={styles.heading} accessibilityRole="header">Debug</Text>
      <Text>Shared contract loaded ({exampleCategory})</Text>
      <View style={styles.deviceId}>
        <UiText variant="label">Device id</UiText>
        <UiText variant="figureSmall" selectable>{describeDeviceId(deviceId)}</UiText>
      </View>
      <DemoMarkerSection />
      <View style={styles.toggle}>
        <Text>Use real location</Text>
        <Switch value={realLocation} onValueChange={onRealLocation} accessibilityLabel="Use real location" />
      </View>
      {locationError !== null && <Text accessibilityLiveRegion="polite">{locationError}</Text>}
      <Text accessibilityLiveRegion="polite">
        Simulate walk: {chosen ? `to ${chosen.name}` : "the default walk"}
      </Text>
      <Button title="Default walk" onPress={() => onRoute(null)} disabled={walking} />
      {DEMO_ROUTES.map(({ id, name }) => (
        <React.Fragment key={id}>
          <Button title={`Walk to ${name}`} onPress={() => onRoute(id)} disabled={walking} />
          <Button title={`Go to ${name}`} onPress={() => onGoTo(id)} disabled={walking} />
        </React.Fragment>
      ))}
      <Button title="Check server" onPress={checkServer} disabled={checking} />
      <Text accessibilityLiveRegion="polite">{connection}</Text>
      <Button title="Check device permissions" onPress={requestPermissions} />
      <Text accessibilityLiveRegion="polite">{permissions}</Text>
      <Text accessibilityLiveRegion="polite">{ar}</Text>
      <Button
        title="Open Google Play Services for AR"
        onPress={() => Linking.openURL("https://play.google.com/store/apps/details?id=com.google.ar.core")
          .catch(() => setAr("Could not open Google Play Services for AR."))}
      />
      <Button title="Open the UI kit preview" onPress={() => setKitPreview(true)} />
      <Modal visible={kitPreview} animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setKitPreview(false)}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <KitPreview onClose={() => setKitPreview(false)} />
        </SafeAreaProvider>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12, padding: 16, borderWidth: 1, borderColor: "#999", borderRadius: 8 },
  heading: { fontSize: 18, fontWeight: "bold" },
  toggle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  deviceId: { gap: space.xs },
});
