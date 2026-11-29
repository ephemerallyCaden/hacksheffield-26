import React, { useState } from "react";
import { StatusBar, StyleSheet, View } from "react-native";
import progression from "../../../fixtures/progression/default.v1.json";
import { Chip } from "./Chip";
import { Hud } from "./HudBar";
import { hudModel } from "./hud";
import { useInsets } from "./insets";
import { Paper } from "./Paper";
import { GentleMiss, MapSheet, ServerUnreachable, StirsSheet } from "./states";
import { UiText } from "./Text";
import { TextButton } from "./TextButton";
import { layout, space } from "./theme";

/** A long dual title, to see the HUD shrink it onto one line. */
const HUD = hudModel({ level: 7, title: "Naturalist-Architect of the Porter Brook", xp: 224 }, progression.levelThresholds);

const STATES = ["Rest", "Walking", "Stirs", "Offline", "Miss"] as const;
type State = (typeof STATES)[number];

/** Where a notice sits: just clear of the map sheet at rest. */
const NOTICE_BOTTOM = 200;

const noop = () => {};

/**
 * The map's chrome from the kit, on graph paper and outside the app's navigation: the HUD with a long title, the map
 * sheet at rest, walking and when something stirs, and the offline and miss snackbars. Opened from the debug panel, so
 * the look can be checked on the demo phone (#39) before the HUD and sheet are wired into the map.
 */
export function KitPreview({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<State>("Rest");
  const { top } = useInsets();
  return (
    <Paper ground="grid" style={StyleSheet.absoluteFill}>
      <StatusBar barStyle="dark-content" />
      <Hud hud={HUD} />
      <View style={[styles.chip, { top: top + layout.hudHeight + space.xxl }]}>
        {state === "Offline" ? <Chip label="2 to develop" queue /> : <Chip label="Off-grid ready" icon="offlineReady" />}
      </View>
      <View style={styles.switcher}>
        <UiText variant="title" accessibilityRole="header">
          Kit preview · {state}
        </UiText>
        <View style={styles.row}>
          {STATES.map((name) => (
            <TextButton key={name} label={name} onPress={() => setState(name)} />
          ))}
          <TextButton label="Close" onPress={onClose} />
        </View>
      </View>
      {(state === "Offline" || state === "Miss") && (
        <View style={styles.notice}>{state === "Offline" ? <ServerUnreachable onRetry={noop} /> : <GentleMiss />}</View>
      )}
      {state === "Stirs" ? (
        <StirsSheet onOpenAr={noop} onJournal={noop} onNotNow={() => setState("Rest")} />
      ) : (
        <MapSheet onJournal={noop} onWalk={() => setState("Walking")} onAr={noop} walking={state === "Walking"} />
      )}
    </Paper>
  );
}

const styles = StyleSheet.create({
  chip: { position: "absolute", right: layout.margin },
  switcher: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md, paddingHorizontal: layout.margin },
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  notice: { position: "absolute", left: space.md, right: space.md, bottom: NOTICE_BOTTOM },
});
