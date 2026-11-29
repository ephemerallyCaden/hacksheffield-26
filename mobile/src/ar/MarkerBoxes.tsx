import React, { useEffect, useImperativeHandle, useState, type Ref } from "react";
import type { ViroDetectionEvent } from "@reactvision/react-viro";
import { StyleSheet, View } from "react-native";
import type { Marker } from "../../../contracts/marker";
import { BOX_HOLD_MS, markerBoxes, seeBoxes, type Sightings } from "./boxes";
import type { DemoBang } from "./demo-marker";
import { line } from "../ui/theme";
import { BANG_COLOR } from "./MarkerScene";

/** How `ArScreen` hands the boxes each detection event, so only they re-render at the detector's 5 fps. */
export type MarkerBoxesHandle = { see(event: ViroDetectionEvent): void };

type Props = {
  ref: Ref<MarkerBoxesHandle>;
  markers: Marker[];
  /** The scene's `markersVisible`: the boxes hide with the "!"s (#20). */
  markersVisible: boolean;
  /** Debug's demo marker "!" (#493), drawn here with its box on the centre of the view while it's on. */
  demo: DemoBang | null;
};

/**
 * A thin outline in the "!"'s colour around each detected "!"'s object, over the AR view (#306); its look is #39's.
 * Debug's demo marker "!" is drawn here too, flat over the view, so it stays on the centre however the phone turns.
 */
export function MarkerBoxes({ ref, markers, markersVisible, demo }: Props) {
  const [seen, setSeen] = useState<{ sightings: Sightings; now: number }>({ sightings: new Map(), now: 0 });
  useImperativeHandle(
    ref,
    () => ({
      see(event) {
        const now = Date.now();
        setSeen((s) => ({ sightings: seeBoxes(s.sightings, event, now), now }));
      },
    }),
    [],
  );

  // If detection events stop arriving, the last boxes still go stale.
  const { sightings } = seen;
  useEffect(() => {
    if (sightings.size === 0) return;
    const timer = setTimeout(() => {
      const now = Date.now();
      setSeen((s) => ({ ...s, now }));
    }, BOX_HOLD_MS);
    return () => clearTimeout(timer);
  }, [sightings]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {markerBoxes({ markers, markersVisible }, sightings, seen.now).map(({ label, box }) => (
        <View key={label} style={[styles.box, { left: box.x, top: box.y, width: box.width, height: box.height }]} />
      ))}
      {demo && markersVisible && (
        <View style={[styles.box, styles.demo, { left: demo.box.x, top: demo.box.y, width: demo.box.width, height: demo.box.height }]}>
          <View style={styles.bangBar} />
          <View style={styles.bangDot} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: "absolute", borderWidth: line.bold, borderRadius: 8, borderColor: BANG_COLOR },
  demo: { alignItems: "center", justifyContent: "center", gap: 4 },
  bangBar: { width: 8, height: 24, borderRadius: 2, backgroundColor: BANG_COLOR },
  bangDot: { width: 8, height: 8, borderRadius: 2, backgroundColor: BANG_COLOR },
});
