import React, { useState } from "react";
import { Viro3DObject, ViroAnimations, ViroBox, ViroMaterials, ViroNode, ViroQuad, ViroSphere, type ViroMaterial } from "@reactvision/react-viro";
import type { Marker } from "../../../contracts/marker";
import { Tier } from "../../../contracts/tier";
import mapPalette from "../../../design/map/map-style.json";
import type { Sfx } from "../feel/beats";
import { PopoutSounds } from "../feel/PopoutSounds";
import { LOCAL_HEIGHT, LOCAL_SCALE, POPOUT_REST, POPOUT_START, popoutAnimations } from "../find/popout";
import { tierLook } from "../ui/tier";
import { HALO_TEXTURE } from "./halo";

type Props = {
  /** Where the Local pops out and stands: `popoutSpot`, on the selected marker's floor, clear of the camera. */
  anchor: Marker["anchor"];
  /** The Local's bundled GLB (#37), or `undefined` for the stand-in shape. */
  model: number | undefined;
  /** For the log lines. */
  localId: string;
  /** The Local's voice as it lands (#497), or `null` for none. */
  voice?: Sfx | null;
  /** The Local's tier, for its halo; `undefined` (phase 1) is common. */
  tier: Tier | undefined;
  /** The pop-out has settled (f36); the Local bobs from here on. */
  onSettled: () => void;
};

ViroAnimations.registerAnimations(popoutAnimations());

/** The halo stands centred on the Local's middle, a third of a Local height behind it, clear of its back. */
const HALO_AT: [number, number, number] = [0, LOCAL_HEIGHT / 2, -LOCAL_HEIGHT / 3];

const haloMaterial = (tier: Tier) => `halo-${tier}`;

/** Unlit and not written to depth, so the Local in front hides its middle and nothing else is hidden by it. */
const haloMaterials: Record<string, ViroMaterial> = {};
for (const tier of Tier.options) {
  const halo = tierLook(tier).halo;
  if (!halo) continue;
  haloMaterials[haloMaterial(tier)] = {
    diffuseTexture: HALO_TEXTURE,
    diffuseColor: halo.color,
    alpha: halo.alpha,
    lightingModel: "Constant",
    writesToDepthBuffer: false,
  };
}

ViroMaterials.createMaterials({
  standInBody: { diffuseColor: mapPalette.ramps.highlight.shade, lightingModel: "Constant" },
  standInFace: { diffuseColor: mapPalette.ink, lightingModel: "Constant" },
  ...haloMaterials,
});

type Phase = "loading" | "popping" | "idle";

/**
 * A Local popping out of its object (motion.md §3), mounted as a direct child of `ViroARScene` at its `anchor`.
 * The outer node scales it to `LOCAL_SCALE` and turns about y to face the camera, so its `z` points from the anchor to the
 * camera; the inner node plays the pop-out keyframes, then the bob. Until the GLB has loaded the Local stays hidden at
 * scale 0.
 */
export function PopoutNode({ anchor, model, localId, voice, tier, onSettled }: Props) {
  const [failed, setFailed] = useState(false);
  const standIn = model === undefined || failed;
  const [phase, setPhase] = useState<Phase>(standIn ? "popping" : "loading");
  const pose = phase === "idle" ? POPOUT_REST : POPOUT_START;

  return (
    <ViroNode position={anchor} scale={[LOCAL_SCALE, LOCAL_SCALE, LOCAL_SCALE]} transformBehaviors={["billboardY"]}>
      <ViroNode
        position={pose.position}
        scale={pose.scale}
        rotation={pose.rotation}
        animation={
          phase === "idle"
            ? { name: "bob", run: true, loop: true }
            : {
                name: "popout",
                run: phase === "popping",
                loop: false,
                onFinish: () => {
                  console.log(`AR-FIND popout settled ${localId}`);
                  setPhase("idle");
                  onSettled();
                },
              }
        }
      >
        <Halo tier={tier} />
        {standIn ? (
          <StandIn />
        ) : (
          <Viro3DObject
            source={model}
            type="GLB"
            onLoadEnd={() => {
              console.log(`AR-FIND model loaded ${localId}`);
              setPhase((p) => (p === "loading" ? "popping" : p));
            }}
            onError={(e) => {
              console.warn(`AR-FIND model failed ${localId} (${JSON.stringify(e.nativeEvent)}); using a stand-in shape`);
              setFailed(true);
              setPhase((p) => (p === "loading" ? "popping" : p));
            }}
          />
        )}
      </ViroNode>
      <PopoutSounds running={phase === "popping"} voice={voice} />
    </ViroNode>
  );
}

/**
 * The tier's halo behind the Local (#63): one camera-facing quad in `tier.<name>.glow`, hard-edged, so it costs one
 * textured draw and no post-processing. It rides the pop-out node, so it pops, squashes and bobs with the Local.
 */
function Halo({ tier = "common" }: { tier: Tier | undefined }) {
  const { halo } = tierLook(tier);
  if (!halo) return null;
  const side = halo.size * LOCAL_HEIGHT;
  return (
    <ViroQuad
      position={HALO_AT}
      width={side}
      height={side}
      materials={[haloMaterial(tier)]}
      transformBehaviors={["billboard"]}
      ignoreEventHandling
    />
  );
}

/** A Local-sized block with two eyes facing +z, for a Local whose GLB isn't bundled yet (logged by the caller, C2). */
function StandIn() {
  const body = LOCAL_HEIGHT * 0.8;
  return (
    <>
      <ViroBox position={[0, body / 2, 0]} width={body * 0.7} height={body} length={body * 0.7} materials={["standInBody"]} />
      <ViroSphere position={[-0.06, body * 0.7, body * 0.35]} radius={0.025} materials={["standInFace"]} />
      <ViroSphere position={[0.06, body * 0.7, body * 0.35]} radius={0.025} materials={["standInFace"]} />
    </>
  );
}
