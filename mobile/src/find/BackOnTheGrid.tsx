import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { reconnect } from "../queue/current";
import type { Navigate } from "../route";
import { Tag } from "../ui/Chip";
import { useInsets } from "../ui/insets";
import { spriteForLocal } from "../ui/sprites";
import { GentleMiss, NOTICE_MS, ReadyToDevelop } from "../ui/states";
import { UiText } from "../ui/Text";
import { color, layout, space } from "../ui/theme";
import { DevelopPrint } from "./DevelopPrint";
import { FlatPopout } from "./FlatPopout";
import { LootDrop } from "./LootDrop";
import { LOOT_DELAY_MS } from "./popout";
import type { ReadyPrint } from "./reconnect";

type Props = { navigate: Navigate };

/**
 * The saved prints back on the grid (#443), over whichever screen is open: the "N prints ready to develop" sheet, then
 * one print's develop step and its reveal. Mounted once, by the app shell.
 */
export function BackOnTheGrid({ navigate }: Props) {
  const view = useSyncExternalStore(reconnect.subscribe, reconnect.view);
  if (view.show === "sheet") {
    return (
      <ReadyToDevelop
        title={view.title}
        snapshots={view.prints.map((print) => print.snapshotUri)}
        bonus={view.prints.some((print) => print.offline)}
        onLater={reconnect.dismiss}
        onDevelop={() => reconnect.develop()}
      />
    );
  }
  if (view.show === "develop") return <DevelopSaved key={view.print.clientId} print={view.print} navigate={navigate} />;
  return null;
}

type Stage = "develop" | "popping" | "settled" | "open" | "miss";

/**
 * A saved print's develop step, as Interact's (#289): it comes up out of the paper, faster for a shake. Then its Local
 * pops out flat in the middle of the screen, with the Off the Grid bonus, and its loot drops with the reward burst; or
 * the gentle miss. Full screen, so touches don't reach the screen below.
 */
function DevelopSaved({ print, navigate }: { print: ReadyPrint; navigate: Navigate }) {
  const local = print.result.local;
  const [stage, setStage] = useState<Stage>("develop");
  const { width, height } = useWindowDimensions();
  const { bottom } = useInsets();
  const at = useMemo(() => ({ x: width / 2, y: height / 2 }), [height, width]);

  const onResolved = useCallback(() => {
    void reconnect.reveal().then((first) => {
      if (!first) {
        reconnect.done();
        return;
      }
      console.log(`reconnect: ${print.clientId} developed into ${local ? `${local.localId} (${local.tier ?? "no tier"})` : "a miss"}`);
      setStage(local ? "popping" : "miss");
    });
  }, [local, print.clientId]);
  const settle = useCallback(() => setStage((s) => (s === "popping" ? "settled" : s)), []);

  useEffect(() => {
    if (stage === "settled") {
      const timer = setTimeout(() => setStage("open"), LOOT_DELAY_MS);
      return () => clearTimeout(timer);
    }
    if (stage === "miss") {
      const timer = setTimeout(reconnect.done, NOTICE_MS);
      return () => clearTimeout(timer);
    }
  }, [stage]);

  return (
    <View style={StyleSheet.absoluteFill}>
      {stage === "develop" ? (
        <DevelopPrint uri={print.snapshotUri} caption="Developing…" resolved tier={local?.tier} onResolved={onResolved} />
      ) : !local ? (
        <View style={[styles.miss, { bottom: bottom + layout.margin }]}>
          <GentleMiss />
        </View>
      ) : (
        <>
          <View style={[StyleSheet.absoluteFill, styles.scrim]} />
          <FlatPopout sprite={spriteForLocal(local.localId)} tier={local.tier} at={at} onSettled={settle} />
          {print.offline && (
            <View style={[styles.bonus, { top: at.y + space.md }]} pointerEvents="none">
              <Tag label="+1 tier" />
              <UiText variant="label" tone="onInk">
                Off the Grid bonus
              </UiText>
            </View>
          )}
          {stage !== "popping" && (
            <LootDrop
              local={local}
              open={stage === "open"}
              onDone={reconnect.done}
              onCollection={() => {
                reconnect.done();
                navigate({ type: "openCollection" });
              }}
              origin={at}
            />
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: color.scrim },
  miss: { position: "absolute", left: layout.margin, right: layout.margin },
  bonus: { position: "absolute", left: 0, right: 0, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 10 },
});
