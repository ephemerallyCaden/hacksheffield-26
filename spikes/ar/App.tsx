import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  isARSupportedOnDevice,
  requestRequiredPermissions,
  ViroARSceneNavigator,
} from "@reactvision/react-viro";
import { SpikeScene } from "./SpikeScene";

type Gate = "checking" | "ready" | "no-camera";

export default function App() {
  const [gate, setGate] = useState<Gate>("checking");

  useEffect(() => {
    console.log(`AR-SPIKE app-start ${Date.now()}`);
    isARSupportedOnDevice().then(
      () => console.log("AR-SPIKE ar-supported"),
      (error: unknown) => console.log(`AR-SPIKE ar-support-check ${String(error)}`),
    );
    requestRequiredPermissions(["camera"]).then((result) => {
      console.log(`AR-SPIKE permissions ${JSON.stringify(result)}`);
      setGate(result.camera === false ? "no-camera" : "ready");
    });
  }, []);

  if (gate !== "ready") {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>{gate}</Text>
      </View>
    );
  }

  return (
    <ViroARSceneNavigator
      autofocus
      initialScene={{ scene: SpikeScene }}
      style={styles.fill}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#111" },
  text: { color: "#fff", fontSize: 18 },
});
