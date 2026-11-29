import React, { useState } from "react";
import { registerRootComponent } from "expo";
import { isARSupportedOnDevice } from "@reactvision/react-viro";
import { ViroONNX } from "@reactvision/react-viro-onnx";
import { Button, Linking, PermissionsAndroid, ScrollView, StyleSheet, Text } from "react-native";
import { ItemCategory } from "../../contracts/item-category";
import { describePermissions } from "./permissions";

// Constructs the lazily created native module, which registers ViroObjectDetector's ONNX provider (#173).
ViroONNX.getVersion();

const exampleCategory = ItemCategory.parse("heritage-building");
const serverUrl = process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000";
const { CAMERA, ACCESS_COARSE_LOCATION, ACCESS_FINE_LOCATION } = PermissionsAndroid.PERMISSIONS;

function App() {
  const [connection, setConnection] = useState("Server connection has not been checked.");
  const [checking, setChecking] = useState(false);
  const [permissions, setPermissions] = useState("Camera and location access have not been checked.");
  const [ar, setAr] = useState("ARCore availability has not been checked.");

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
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.title}>Locals</Text>
      <Text>Shared contract loaded ({exampleCategory})</Text>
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 24, paddingTop: 64, gap: 16 },
  title: { fontSize: 28, fontWeight: "bold" },
});

registerRootComponent(App);
