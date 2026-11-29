import React, { type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { statusBarHeight } from "./insets";
import { Key } from "./Key";
import { UiText } from "./Text";
import { layout, space } from "./theme";

type Props = { title: string; onBack: () => void; backLabel?: string; end?: ReactNode };

/** The top bar of a full page (the journal, the profile, credits): a back key, the title, and a figure at the end. */
export function AppBar({ title, onBack, backLabel = "Back", end }: Props) {
  return (
    <View style={styles.bar}>
      <Key icon="back" accessibilityLabel={backLabel} onPress={onBack} />
      <UiText variant="pageTitle" accessibilityRole="header" style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {title}
      </UiText>
      {end}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingTop: statusBarHeight + space.xs,
    paddingLeft: space.md,
    paddingRight: layout.margin,
    paddingBottom: space.sm,
  },
  title: { flex: 1 },
});
