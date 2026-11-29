import React from "react";
import { Image, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { BottomBar } from "./BottomBar";
import { Tag } from "./Chip";
import { XpBar } from "./HudBar";
import { primaryDisc } from "./primary-disc";
import { Latent, Print } from "./Print";
import { Sheet } from "./Sheet";
import { Snackbar } from "./Snackbar";
import { Figures, UiText } from "./Text";
import { space } from "./theme";
import { walkKey } from "./walk-key";

// The designed states of the demo path (design/screens/), built from the kit so #16, #20 and #60 can drop them in.

type MapSheetProps = {
  onJournal: () => void;
  onAr: () => void;
  /** The small Walk key beside the disc (#505): the demo's quick walk, as Demo controls → Simulate walk. */
  onWalk?: () => void;
  /** A demo walk is running (#486: started from the demo controls); the line over the keys says so. */
  walking?: boolean;
  /** At rest, the line over the keys: the city's % explored (#298), else an invitation to walk. */
  caption?: string;
  /** At rest, a thin rule under the caption filled to this share, 0 to 1. */
  progress?: number;
  /** A notice just above the sheet, such as `ServerUnreachable`. */
  notice?: React.ReactNode;
  /** Where the sheet lands on screen, for keeping map labels clear of it. */
  onLayout?: (event: LayoutChangeEvent) => void;
};

/** The map's sheet at rest: Journal, the round AR disc, the real app's main action (#16, #486), and a small Walk key (#505). */
export function MapSheet({ onJournal, onAr, onWalk, walking = false, caption, progress, notice, onLayout }: MapSheetProps) {
  const disc = primaryDisc(walking ? "walking" : "rest");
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
        primary={{ icon: disc.icon, label: disc.label, awake: disc.awake, onPress: onAr, accessibilityHint: "Opens AR to look for Locals" }}
        end={onWalk && { ...walkKey(walking), onPress: onWalk, accessibilityHint: "Walks the demo track" }}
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
          end={{ icon: "close", label: "Not now", onPress: onNotNow }}
        />
      </View>
    </Sheet>
  );
}

/** Interact with no signal: the snapshot is saved to develop back on the grid, and AR carries on. Pass it as `ArChrome`'s `notice` (#443). */
export function SavedOffGrid() {
  return <Snackbar title="Saved off the grid" detail="It develops when you’re back online." />;
}

type ReadyProps = {
  /** "N prints ready to develop". */
  title: string;
  /** The saved snapshots, in the order they were taken; the first few show as a stack of latent prints. */
  snapshots: string[];
  /** One of them was taken with no signal: the Off the Grid bonus. */
  bonus: boolean;
  onLater: () => void;
  onDevelop: () => void;
};

/** How each saved print in the stack leans, one per print shown (`map-offline`'s sheet). */
const LEANS = ["-3deg", "4deg", "-1deg"] as const;
const STACK_WELL = 44;

/** Back on the grid: the saved prints come up to develop, over whichever screen is open (#443). Later keeps them in the journal. */
export function ReadyToDevelop({ title, snapshots, bonus, onLater, onDevelop }: ReadyProps) {
  return (
    <Sheet
      title={title}
      body="The snapshots you saved off the grid can develop now."
      secondary={{ label: "Later", onPress: onLater, accessibilityHint: "Keeps them in the journal" }}
      primary={{ label: "Develop", onPress: onDevelop }}
    >
      <View style={styles.stack}>
        {snapshots.slice(0, LEANS.length).map((uri, i) => (
          <View key={uri} style={[i > 0 && styles.stacked, { transform: [{ rotate: LEANS[i] ?? "0deg" }] }]}>
            <Print size={STACK_WELL}>
              <Latent>
                <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              </Latent>
            </Print>
          </View>
        ))}
        {bonus && (
          <View style={styles.bonus}>
            <Tag label="+1 tier" />
            <UiText variant="label">Off the Grid bonus</UiText>
          </View>
        )}
      </View>
    </Sheet>
  );
}

/** How long a find's notice (the gentle miss, "Saved off the grid") stays up (motion.md §2). */
export const NOTICE_MS = 2_500;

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
  stack: { flexDirection: "row", alignItems: "center", marginTop: space.lg },
  stacked: { marginLeft: -18 },
  bonus: { flexDirection: "row", alignItems: "center", gap: 10, marginLeft: space.lg },
});
