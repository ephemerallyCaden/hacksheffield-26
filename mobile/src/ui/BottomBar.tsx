import React from "react";
import { StyleSheet, View } from "react-native";
import { Disc } from "./Disc";
import type { IconName } from "./Icon";
import { Key } from "./Key";

type Action = { icon: IconName; label: string; onPress?: () => void; accessibilityHint?: string };

type Props = {
  onJournal?: () => void;
  /** The round primary in the middle: Walk at rest, Open AR when something stirs. */
  primary: Action & { busy?: boolean; awake?: boolean; onLongPress?: () => void };
  /** The key on the right: AR at rest, "Not now" when something stirs. */
  end: Action;
};

/** The labelled bottom bar, inside the map's sheet: Journal on the left, the primary disc, a key on the right. */
export function BottomBar({ onJournal, primary, end }: Props) {
  return (
    <View style={styles.bar} accessibilityRole="toolbar" accessibilityLabel="Actions">
      <Key icon="journal" label="Journal" onPress={onJournal} />
      <Disc {...primary} />
      <Key {...end} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
});
