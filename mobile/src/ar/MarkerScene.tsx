import React, { createContext, useContext, type RefObject } from "react";
import { ViroARScene, ViroBox, ViroMaterials, ViroNode } from "@reactvision/react-viro";
import type { Marker } from "../../../contracts/marker";
import { markerPosition } from "./placement";

/** What `ArScreen` hands the scene; Viro renders the scene inside the navigator, so it arrives by context rather than props. */
type MarkerSceneState = {
  markers: Marker[];
  /** `false` hides every "!" without unmounting it, so its anchor survives (Interact hides them for the snapshot, #20). */
  markersVisible: boolean;
  /** Attached to the `ViroARScene`, for `performARHitTestWithPoint`. */
  sceneRef: RefObject<ViroARScene | null>;
};

export const MarkerSceneContext = createContext<MarkerSceneState>({ markers: [], markersVisible: true, sceneRef: { current: null } });

ViroMaterials.createMaterials({
  markerBang: { diffuseColor: "#FFD23F", lightingModel: "Constant" },
});

/** A plain "!" about 5.5 cm tall, centred on its node; its look is #39's. */
function Bang() {
  return (
    <>
      <ViroBox position={[0, 0.0125, 0]} width={0.012} height={0.035} length={0.012} materials={["markerBang"]} />
      <ViroBox position={[0, -0.0215, 0]} width={0.012} height={0.012} length={0.012} materials={["markerBang"]} />
    </>
  );
}

/**
 * The AR scene: one billboard "!" per marker, each a direct child of `ViroARScene` at a fixed position,
 * so Viro anchors it where it was first placed and it never moves after.
 */
export function MarkerScene() {
  const { markers, markersVisible, sceneRef } = useContext(MarkerSceneContext);
  return (
    <ViroARScene ref={sceneRef} onDepthReady={() => console.log("AR-MARKERS depth-ready")}>
      {markers.map((m) => (
        <ViroNode
          key={`${m.label}@${m.anchor.join(",")}`}
          position={markerPosition(m.anchor)}
          transformBehaviors={["billboard"]}
          visible={markersVisible}
        >
          <Bang />
        </ViroNode>
      ))}
    </ViroARScene>
  );
}
