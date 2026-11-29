import React from "react";
import { StyleSheet, View } from "react-native";
import { Disc } from "./Disc";
import type { IconName } from "./Icon";
import { Key } from "./Key";

type Action = { icon: IconName; label: string; onPress?: () => void; accessibilityLabel?: string; accessibilityHint?: string; disabled?: boolean };

type Props = {
  onJournal?: () => void;
  /** The round primary in the middle: AR, or the amber Open AR when something stirs (#486). */
  primary: Action & { busy?: boolean; awake?: boolean; onLongPress?: () => void };
  /** The key on the right, if any: "Not now" when something stirs, Walk at rest (#505). Without one, the disc stays centred. */
  end?: Action;
};

/** The labelled bottom bar, inside the map's sheet: Journal on the left, the primary disc, maybe a key on the right. */
export function BottomBar({ onJournal, primary, end }: Props) {
  return (
    <View style={styles.bar} accessibilityRole="toolbar" accessibilityLabel="Actions">
      <Key icon="journal" label="Journal" onPress={onJournal} />
      <Disc {...primary} />
      {end ? <Key {...end} /> : <View style={styles.room} />}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  room: { width: 72 },
});
