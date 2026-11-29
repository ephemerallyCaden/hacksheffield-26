import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { demoMarker, DEMO_MARKERS } from "./ar/demo-marker";
import { Pill } from "./ui/Pill";
import { UiText } from "./ui/Text";
import { space } from "./ui/theme";

const CHOICES: readonly { id: string | null; name: string }[] = [...DEMO_MARKERS, { id: null, name: "Off" }];

/**
 * Debug's Demo marker (#475), a filming aid: AR shows a "!" for the chosen Local on the centre of the view, at any hex,
 * and Interact on it finds that Local. The choice lasts until Off or an app restart.
 */
export function DemoMarkerSection() {
  const [chosen, setChosen] = useState(demoMarker.current);
  const choose = (id: string | null) => {
    demoMarker.choose(id);
    setChosen(id);
  };
  return (
    <View style={styles.section}>
      <UiText variant="label">Demo marker</UiText>
      <UiText>{`A "!" for this Local on the centre of AR's view, anywhere.`}</UiText>
      {CHOICES.map(({ id, name }) => (
        <Pill
          key={id ?? "off"}
          wide
          label={name}
          variant={id === chosen ? "primary" : "secondary"}
          onPress={() => choose(id)}
          accessibilityLabel={`Demo marker: ${name}${id === chosen ? ", chosen" : ""}`}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
});
