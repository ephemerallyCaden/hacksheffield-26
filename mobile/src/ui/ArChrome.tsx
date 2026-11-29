import React, { type ReactNode } from "react";
import { StatusBar, StyleSheet, View, useWindowDimensions } from "react-native";
import { arPrompt } from "./ar-prompt";
import { Key } from "./Key";
import { Loading } from "./Loading";
import { Paper } from "./Paper";
import { Pill } from "./Pill";
import { NoCamera } from "./states";
import { UiText } from "./Text";
import { color, layout, space, withAlpha } from "./theme";

const EDGE = 14;
const INTERACT_MIN = 232;
const AIM = { width: 200, height: 220, corner: 28, stroke: 3 };

/**
 * AR mode's chrome, drawn over the AR view (#39). The AR mechanics (#19, #20) drive it through these props.
 * Touches outside its controls fall through to the AR view, so taps on the feed still reach the scene.
 */
export type ArChromeProps = {
  /** `checking` while the camera permission is asked, `denied` when it isn't granted, `ready` once AR runs. */
  camera: "checking" | "ready" | "denied";
  /** How many "!" markers are placed, for the hint ("3 stir here"). */
  markers: number;
  /** A "!" is in view, centred in the brackets: Interact wakes and the brackets turn amber. */
  interactEnabled: boolean;
  /** Grabs the AR view in place (P2: never the camera app). Interact stays disabled without it. */
  onInteract?: () => void;
  onClose: () => void;
  onJournal: () => void;
  /** The no-camera sheet's Allow. */
  onAllowCamera?: () => void;
  /** Find-flow overlays drawn above the chrome: `GentleMiss`, `AlreadyMet`, `StillDeveloping` (#20). */
  children?: ReactNode;
};

export function ArChrome({ camera, markers, interactEnabled, onInteract, onClose, onJournal, onAllowCamera, children }: ArChromeProps) {
  const top = (StatusBar.currentHeight ?? layout.statusBar) + space.md;
  const close = (
    <View style={[styles.close, { top }]}>
      <Key icon="close" bare float accessibilityLabel="Close AR" onPress={onClose} />
    </View>
  );

  if (camera !== "ready") {
    return (
      <Paper style={StyleSheet.absoluteFill}>
        {camera === "checking" ? <Loading label="Starting AR…" /> : <NoCamera onNotNow={onClose} onAllow={() => onAllowCamera?.()} />}
        {close}
      </Paper>
    );
  }

  const awake = interactEnabled && onInteract !== undefined;
  const prompt = arPrompt({ markers, interactEnabled: awake });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <StatusBar barStyle="light-content" />
      <Aim ready={awake} />
      {close}
      <View style={[styles.top, { top }]} pointerEvents="none">
        <View style={styles.hint} accessible accessibilityRole="text" accessibilityLiveRegion="polite" accessibilityLabel={`${prompt.title}. ${prompt.detail}`}>
          <UiText variant="title" style={styles.hintTitle}>
            {prompt.title}
          </UiText>
          <UiText variant="caption" tone="soft" style={styles.hintDetail}>
            {prompt.detail}
          </UiText>
        </View>
      </View>
      <InteractBar label={prompt.interact} awake={awake} onInteract={onInteract} onJournal={onJournal} />
      {children}
    </View>
  );
}

function InteractBar({ label, awake, onInteract, onJournal }: { label: string; awake: boolean; onInteract?: () => void; onJournal: () => void }) {
  const { width } = useWindowDimensions();
  const minWidth = Math.min(INTERACT_MIN, width - 2 * (EDGE + 48 + space.sm));
  return (
    <View style={styles.bottom} pointerEvents="box-none">
      <Pill
        label={label}
        large
        bang={awake}
        sparkle={awake}
        disabled={!awake}
        onPress={onInteract}
        accessibilityHint={awake ? "Meets the Local in view" : "Point at a ! first"}
        style={{ minWidth }}
      />
      <View style={styles.journal}>
        <Key icon="journal" bare float accessibilityLabel="Journal" onPress={onJournal} />
      </View>
    </View>
  );
}

/** The brackets where a "!" counts as centred; amber once one is. */
function Aim({ ready }: { ready: boolean }) {
  const tint = ready ? color.accent : withAlpha(color.paperBright, 0.95);
  return (
    <View style={styles.aim} pointerEvents="none">
      {CORNERS.map((corner) => (
        <View key={corner.key} style={[styles.corner, corner.style, { borderColor: tint }]} />
      ))}
    </View>
  );
}

const CORNERS = [
  { key: "tl", style: { left: 0, top: 0, borderTopWidth: AIM.stroke, borderLeftWidth: AIM.stroke, borderTopLeftRadius: 8 } },
  { key: "tr", style: { right: 0, top: 0, borderTopWidth: AIM.stroke, borderRightWidth: AIM.stroke, borderTopRightRadius: 8 } },
  { key: "bl", style: { left: 0, bottom: 0, borderBottomWidth: AIM.stroke, borderLeftWidth: AIM.stroke, borderBottomLeftRadius: 8 } },
  { key: "br", style: { right: 0, bottom: 0, borderBottomWidth: AIM.stroke, borderRightWidth: AIM.stroke, borderBottomRightRadius: 8 } },
];

const styles = StyleSheet.create({
  close: { position: "absolute", left: EDGE },
  top: { position: "absolute", left: EDGE + 48 + space.sm, right: layout.margin, alignItems: "center" },
  hint: { alignItems: "center", paddingVertical: 10, paddingHorizontal: layout.margin, borderRadius: 22, backgroundColor: color.scrimLight },
  hintTitle: { fontSize: 17, lineHeight: 22, textAlign: "center" },
  hintDetail: { textAlign: "center" },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: layout.gestureBar + layout.margin,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  journal: { position: "absolute", right: EDGE },
  aim: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: AIM.width,
    height: AIM.height,
    marginLeft: -AIM.width / 2,
    marginTop: -AIM.height / 2,
  },
  corner: { position: "absolute", width: AIM.corner, height: AIM.corner },
});
