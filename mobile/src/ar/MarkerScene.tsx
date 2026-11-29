import React, { createContext, useContext, type RefObject } from "react";
import { ViroARScene, ViroBox, ViroMaterials, ViroNode } from "@reactvision/react-viro";
import type { Marker } from "../../../contracts/marker";
import { markerPosition } from "./placement";
import { PopoutNode } from "./PopoutNode";

/** A Local that has popped out of its object in this AR session (#20). */
export type PoppedLocal = React.ComponentProps<typeof PopoutNode> & { key: string };

/** What `ArScreen` hands the scene; Viro renders the scene inside the navigator, so it arrives by context rather than props. */
type MarkerSceneState = {
  markers: Marker[];
  /** `false` hides every "!" without unmounting it, so its anchor survives (Interact hides them for the snapshot, #20). */
  markersVisible: boolean;
  /** The Locals popped out so far, each standing at its `popoutSpot`, near its marker's anchor. */
  locals: PoppedLocal[];
  /** Attached to the `ViroARScene`, for `performARHitTestWithPoint`. */
  sceneRef: RefObject<ViroARScene | null>;
};

export const MarkerSceneContext = createContext<MarkerSceneState>({ markers: [], markersVisible: true, locals: [], sceneRef: { current: null } });

/** The "!"'s colour, which its box shares (#306). */
export const BANG_COLOR = "#FFD23F";

ViroMaterials.createMaterials({
  markerBang: { diffuseColor: BANG_COLOR, lightingModel: "Constant" },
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
 * The AR scene: one billboard "!" per marker, and each popped-out Local, all direct children of `ViroARScene` at fixed
 * positions, so Viro anchors each where it was first placed and it never moves after.
 */
export function MarkerScene() {
  const { markers, markersVisible, locals, sceneRef } = useContext(MarkerSceneContext);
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
      {locals.map(({ key, ...local }) => (
        <PopoutNode key={key} {...local} />
      ))}
    </ViroARScene>
  );
}
