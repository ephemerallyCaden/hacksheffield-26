import React from "react";
import { Image, StyleSheet, View, type ImageSourcePropType, type LayoutChangeEvent } from "react-native";
import { BottomBar } from "./BottomBar";
import { Chip, Tag } from "./Chip";
import { XpBar } from "./HudBar";
import { Icon } from "./Icon";
import { useInsets } from "./insets";
import { Latent, Print } from "./Print";
import { Sheet } from "./Sheet";
import { Snackbar } from "./Snackbar";
import { Figures, UiText } from "./Text";
import { color, layout, space } from "./theme";

// The designed states of the demo path (design/screens/), built from the kit so #16, #20 and #60 can drop them in.

/** How far below the status bar a find's print hangs. */
const PRINT_DROP = 64;

type MapSheetProps = {
  onJournal: () => void;
  onWalk: () => void;
  onAr: () => void;
  walking?: boolean;
  /** At rest, the line over the keys: the city's % explored (#298), else an invitation to walk. */
  caption?: string;
  /** At rest, a thin rule under the caption filled to this share, 0 to 1. */
  progress?: number;
  /** A long press on the Walk disc: the map's debug panel, kept out of the chrome. */
  onDebug?: () => void;
  /** A notice just above the sheet, such as `ServerUnreachable`. */
  notice?: React.ReactNode;
  /** Where the sheet lands on screen, for keeping map labels clear of it. */
  onLayout?: (event: LayoutChangeEvent) => void;
};

/** The map's sheet at rest: Journal, the Walk disc ("Walking" while the walk runs), and AR (#16). */
export function MapSheet({ onJournal, onWalk, onAr, walking = false, caption, progress, onDebug, notice, onLayout }: MapSheetProps) {
  const measured = !walking && progress !== undefined;
  return (
    <Sheet above={notice} onLayout={onLayout}>
      <View style={styles.prompt}>
        <Figures variant="body" style={styles.centred} accessibilityLiveRegion="polite">
          {walking ? "Walking to a new hex…" : (caption ?? "Walk somewhere you’ve never been.")}
        </Figures>
        {measured && <XpBar fill={progress} label={caption ?? "Explored"} />}
      </View>
      <BottomBar
        onJournal={onJournal}
        primary={{
          icon: "walk",
          label: walking ? "Walking" : "Walk",
          busy: walking,
          onPress: onWalk,
          onLongPress: onDebug,
          accessibilityHint: "Simulates a walk",
        }}
        end={{ icon: "look", label: "AR", onPress: onAr }}
      />
    </Sheet>
  );
}

type StirsProps = {
  onOpenAr: () => void;
  onJournal: () => void;
  onNotNow: () => void;
  notice?: React.ReactNode;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/** "Something stirs here": arriving in a new hex. Open AR becomes the awake primary; Walk steps aside as "Not now" (#16). */
export function StirsSheet({ onOpenAr, onJournal, onNotNow, notice, onLayout }: StirsProps) {
  return (
    <Sheet title="Something stirs here" body="Locals live in the things around you. Hold your phone up to look." centred above={notice} onLayout={onLayout}>
      <View style={styles.bar}>
        <BottomBar
          onJournal={onJournal}
          primary={{ icon: "look", label: "Open AR", awake: true, onPress: onOpenAr }}
          end={{ icon: "walk", label: "Not now", onPress: onNotNow }}
        />
      </View>
    </Sheet>
  );
}

/** Over the AR feed: the find's print above a docked sheet, on the dimmed feed. */
function FindOverlay({ chip, print, children }: { chip?: string; print: React.ReactNode; children: React.ReactNode }) {
  const { top } = useInsets();
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, styles.scrim]} />
      {chip && (
        <View style={[styles.chip, { top: top + space.lg }]}>
          <Chip label={chip} queue />
        </View>
      )}
      <View style={[styles.print, { paddingTop: top + PRINT_DROP }]}>{print}</View>
      {children}
    </View>
  );
}

type StillDevelopingProps = {
  /** The grabbed AR view, shown latent. */
  snapshot?: ImageSourcePropType;
  /** How many snapshots wait to develop, for the chip. */
  queued: number;
  onJournal: () => void;
  onDone: () => void;
};

/** "Still developing…": no signal, so the snapshot is saved undeveloped with the Off the Grid bonus (#20, #60). */
export function StillDeveloping({ snapshot, queued, onJournal, onDone }: StillDevelopingProps) {
  const well = 204;
  return (
    <FindOverlay
      chip={`${queued} to develop`}
      print={
        <Print size={well} captionEnd="Develops back on the grid" caption="Saved">
          {snapshot && (
            <Latent>
              <Image source={snapshot} style={StyleSheet.absoluteFill} resizeMode="cover" />
            </Latent>
          )}
          <View style={styles.wellCentre}>
            <Icon name="noSignal" size={28} />
          </View>
        </Print>
      }
    >
      <Sheet
        title="Still developing…"
        body="No signal here, so your snapshot is saved on the phone. It develops by itself once you’re back on the grid."
        secondary={{ label: "Journal", onPress: onJournal }}
        primary={{ label: "Got it", onPress: onDone }}
      >
        <View style={styles.bonus}>
          <Tag label="+1 tier" />
          <UiText variant="label">Off the Grid bonus</UiText>
        </View>
      </Sheet>
    </FindOverlay>
  );
}

type AlreadyMetProps = {
  name: string;
  /** When it was met here, for the caption ("23:41"). */
  metAt: string;
  sprite?: ImageSourcePropType;
  /** Its tier's sky (`tier.<name>.sky`). */
  sky?: string;
  onJournal: () => void;
  onDone: () => void;
};

/** "You've already met this one here": the print develops into the Local again, and nothing drops twice (#20). */
export function AlreadyMet({ name, metAt, sprite, sky, onJournal, onDone }: AlreadyMetProps) {
  return (
    <FindOverlay
      print={
        <Print size={224} sky={sky} caption={name} captionEnd={`Met · ${metAt}`}>
          {sprite && <Image source={sprite} style={styles.local} accessibilityIgnoresInvertColors />}
        </Print>
      }
    >
      <Sheet
        title="You’ve already met this one here"
        body={`${name} is in your journal from this hex, so nothing drops twice. Look for something stranger, or walk somewhere new.`}
        secondary={{ label: "Journal", onPress: onJournal }}
        primary={{ label: "Got it", onPress: onDone }}
      />
    </FindOverlay>
  );
}

/** The gentle miss: nothing here, and no red error. Pass it as `ArChrome`'s `notice` (#20). */
export function GentleMiss() {
  return <Snackbar title="Nothing stirs here…" detail="try something stranger." />;
}

/** "Can't reach the server": finds are kept and retried; Try again retries now (#60). Place it above the map's sheet. */
export function ServerUnreachable({ onRetry, retrying = true }: { onRetry: () => void; retrying?: boolean }) {
  return (
    <Snackbar
      title="Can’t reach the server"
      detail={retrying ? "Finds are saved · retrying" : "Finds are saved"}
      working={retrying}
      action={{ label: "Try again", onPress: onRetry }}
    />
  );
}

/** The empty journal: what fills it, and the way back to the map. */
export function EmptyJournal({ onNotNow, onExplore }: { onNotNow: () => void; onExplore: () => void }) {
  return (
    <Sheet
      title="A blank journal"
      body="Every Local you meet gets a page here, stamped with the place you met it. Walk somewhere new, then press Interact on a “!”."
      secondary={{ label: "Not now", onPress: onNotNow }}
      primary={{ label: "Explore", onPress: onExplore }}
    />
  );
}

/** No camera permission: AR can't show the "!" markers until it can see (P2: nothing leaves the phone before Interact). */
export function NoCamera({ onNotNow, onAllow }: { onNotNow: () => void; onAllow: () => void }) {
  return (
    <Sheet
      icon="look"
      title="Let AR see the table"
      body="AR needs the camera: the “!” markers float in the live view. Nothing leaves your phone until you press Interact."
      secondary={{ label: "Not now", onPress: onNotNow }}
      primary={{ label: "Allow", onPress: onAllow }}
    />
  );
}

const styles = StyleSheet.create({
  bar: { marginTop: space.xl },
  prompt: { marginBottom: space.md + 2, paddingHorizontal: space.xxl },
  centred: { textAlign: "center" },
  scrim: { backgroundColor: color.scrim },
  chip: { position: "absolute", right: layout.margin },
  print: { alignItems: "center" },
  wellCentre: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  local: { width: 192, height: 192, marginBottom: space.xs },
  bonus: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: space.lg },
});
