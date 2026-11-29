import React from "react";
import { Button, StyleSheet, Text, View } from "react-native";
import mapPalette from "../../../design/map/map-style.json";

type Props = { text: string; onDone: () => void };

const { ink } = mapPalette;

/** A find's end that isn't a Local or a miss: "You've already met this one here", or "Can't reach the server". */
export function FindNotice({ text, onDone }: Props) {
  return (
    <View style={styles.notice}>
      <Text style={styles.text} accessibilityLiveRegion="polite">
        {text}
      </Text>
      <Button title="OK" onPress={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { position: "absolute", left: 16, right: 16, bottom: 120, gap: 12, padding: 16, borderWidth: 1.5, borderColor: ink, backgroundColor: mapPalette.ramps.render.light },
  text: { fontSize: 18, color: ink, textAlign: "center" },
});
