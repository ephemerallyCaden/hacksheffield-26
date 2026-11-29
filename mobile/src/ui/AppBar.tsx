import React, { type ReactNode } from "react";
import { StatusBar, StyleSheet, View } from "react-native";
import { Key } from "./Key";
import { UiText } from "./Text";
import { layout, space } from "./theme";

type Props = { title: string; onBack: () => void; backLabel?: string; end?: ReactNode };

/** The top bar of a full page (the journal, the profile, credits): a back key, the title, and a figure at the end. */
export function AppBar({ title, onBack, backLabel = "Back", end }: Props) {
  const top = StatusBar.currentHeight ?? layout.statusBar;
  return (
    <View style={[styles.bar, { paddingTop: top + space.xs }]}>
      <Key icon="back" bare accessibilityLabel={backLabel} onPress={onBack} />
      <UiText variant="headline" accessibilityRole="header" style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {title}
      </UiText>
      {end}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: space.md, paddingLeft: space.md, paddingRight: layout.margin, paddingBottom: space.sm },
  title: { flex: 1, fontSize: 24, lineHeight: 30 },
});
