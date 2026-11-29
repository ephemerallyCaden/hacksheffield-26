import React, { useEffect, useImperativeHandle, useState, type Ref } from "react";
import type { ViroDetectionEvent } from "@reactvision/react-viro";
import { StyleSheet, View } from "react-native";
import type { Marker } from "../../../contracts/marker";
import { BOX_HOLD_MS, markerBoxes, seeBoxes, type Sightings } from "./boxes";
import { line } from "../ui/theme";
import { BANG_COLOR } from "./MarkerScene";

/** How `ArScreen` hands the boxes each detection event, so only they re-render at the detector's 5 fps. */
export type MarkerBoxesHandle = { see(event: ViroDetectionEvent): void };

type Props = {
  ref: Ref<MarkerBoxesHandle>;
  markers: Marker[];
  /** The scene's `markersVisible`: the boxes hide with the "!"s (#20). */
  markersVisible: boolean;
};

/** A thin outline in the "!"'s colour around each detected "!"'s object, over the AR view (#306); its look is #39's. */
export function MarkerBoxes({ ref, markers, markersVisible }: Props) {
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
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: "absolute", borderWidth: line.bold, borderRadius: 8, borderColor: BANG_COLOR },
});
