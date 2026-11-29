import React, { type ReactNode } from "react";
import { Pressable, StatusBar, StyleSheet, View, useWindowDimensions } from "react-native";
import { feel } from "../feel/device";
import { arPrompt } from "./ar-prompt";
import { useInsets } from "./insets";
import { Key } from "./Key";
import { Loading } from "./Loading";
import { Paper } from "./Paper";
import { Pill } from "./Pill";
import { NoCamera } from "./states";
import { Figures, UiText } from "./Text";
import { color, layout, size, space, withAlpha } from "./theme";

const EDGE = 14;
/** From the screen edge past a 48 dp key in the corner, and the gap after it. */
const SIDE = EDGE + size.touchMin + space.sm;
const INTERACT_MIN = 232;
const AIM = { width: 200, height: 220, corner: 28, stroke: 3 };

/** AR mode's chrome before AR runs: "Starting AR…" while the camera permission is asked, or the no-camera sheet. */
export function ArGate({ camera, onClose, onAllowCamera }: { camera: "checking" | "denied"; onClose: () => void; onAllowCamera: () => void }) {
  return (
    <Paper ground="grid" style={StyleSheet.absoluteFill}>
      {camera === "checking" ? <Loading label="Starting AR…" /> : <NoCamera onNotNow={onClose} onAllow={onAllowCamera} />}
      <CloseKey onClose={onClose} />
    </Paper>
  );
}

type ArChromeProps = {
  /** How many "!" markers are placed, for the hint ("3 stir here"). */
  markers: number;
  /** A "!" is on screen, or was within the last second (#20): Interact wakes and the brackets turn amber. */
  interactEnabled: boolean;
  /** Grabs the AR view in place (P2: never the camera app). Interact stays disabled without it. */
  onInteract?: () => void;
  /** A tap on the hint: acts as Interact on the nearest "!" (#20). The hint isn't tappable without it. */
  onHint?: () => void;
  onClose: () => void;
  onJournal: () => void;
  /** A notice stacked just above the Interact pill, such as `GentleMiss` (#20). */
  notice?: ReactNode;
  /** A find-flow overlay (the develop print, the loot drop, #20). While one is shown it replaces the chrome over the feed. */
  children?: ReactNode;
};

/**
 * The running AR session's chrome (#39), driven by the AR mechanics (#19, #20): close, the hint, the aim brackets,
 * Interact and the journal key. Touches outside its controls fall through to the AR view.
 */
export function ArChrome({ markers, interactEnabled, onInteract, onHint, onClose, onJournal, notice, children }: ArChromeProps) {
  const awake = interactEnabled && onInteract !== undefined;
  const prompt = arPrompt({ markers, interactEnabled: awake });
  const { top, bottom } = useInsets();
  if (children) {
    return (
      <View style={StyleSheet.absoluteFill}>
        <StatusBar barStyle="light-content" />
        {children}
      </View>
    );
  }
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <StatusBar barStyle="light-content" />
      <Aim ready={awake} />
      <CloseKey onClose={onClose} />
      <View style={[styles.top, { top: top + space.md }]} pointerEvents={onHint ? "box-none" : "none"}>
        <Pressable
          style={styles.hint}
          onPressIn={() => feel.press("key")}
          onPress={onHint}
          disabled={!onHint}
          accessible
          accessibilityRole={onHint ? "button" : "text"}
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${prompt.title}. ${prompt.detail}`}
        >
          <UiText variant="control" style={styles.centred}>
            {prompt.title}
          </UiText>
          <Figures variant="caption" style={styles.centred} textBreakStrategy="balanced">
            {prompt.detail}
          </Figures>
        </Pressable>
      </View>
      <View style={[styles.bottom, { bottom: bottom + layout.margin }]} pointerEvents="box-none">
        {notice && (
          <View style={styles.notice} pointerEvents="none">
            {notice}
          </View>
        )}
        <InteractBar label={prompt.interact} awake={awake} onInteract={onInteract} onJournal={onJournal} />
      </View>
    </View>
  );
}

function CloseKey({ onClose }: { onClose: () => void }) {
  const { top } = useInsets();
  return (
    <View style={[styles.close, { top: top + space.md }]}>
      <Key icon="close" float accessibilityLabel="Close AR" onPress={onClose} />
    </View>
  );
}

function InteractBar({ label, awake, onInteract, onJournal }: { label: string; awake: boolean; onInteract?: () => void; onJournal: () => void }) {
  const { width } = useWindowDimensions();
  return (
    <View style={styles.interact} pointerEvents="box-none">
      <Pill
        label={label}
        large
        bang={awake}
        sparkle={awake}
        disabled={!awake}
        onPress={onInteract}
        accessibilityHint={awake ? "Meets the Local in view" : "Point at a ! first"}
        style={{ minWidth: Math.min(INTERACT_MIN, width - 2 * SIDE) }}
      />
      <View style={styles.journal}>
        <Key icon="journal" float accessibilityLabel="Journal" onPress={onJournal} />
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
  top: { position: "absolute", left: SIDE, right: layout.margin, alignItems: "center" },
  hint: { alignItems: "center", paddingVertical: 10, paddingHorizontal: layout.margin, borderRadius: 22, backgroundColor: color.scrimLight },
  centred: { textAlign: "center" },
  bottom: { position: "absolute", left: 0, right: 0, gap: space.xl },
  notice: { paddingHorizontal: space.md },
  interact: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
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
