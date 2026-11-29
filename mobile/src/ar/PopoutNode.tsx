import React, { useEffect, useState, type ReactNode } from "react";
import { Viro3DObject, ViroAnimations, ViroBox, ViroMaterials, ViroNode, ViroQuad, ViroSphere, type ViroMaterial } from "@reactvision/react-viro";
import type { Marker } from "../../../contracts/marker";
import { Tier } from "../../../contracts/tier";
import mapPalette from "../../../design/map/map-style.json";
import type { Sfx } from "../feel/beats";
import { PopoutSounds } from "../feel/PopoutSounds";
import { LOCAL_HEIGHT, LOCAL_SCALE, POPOUT_REST, POPOUT_START, popoutAnimations } from "../find/popout";
import { hasHappy } from "../models";
import { tierLook } from "../ui/tier";
import { useMotion } from "../ui/useMotion";
import { createLocalClips, type Clip, type Clock } from "./clips";
import { createFacing, type CameraFeed } from "./facing";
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
  /** The camera's position, 10–15 times a second: the Local turns to face it once it has landed (#496). */
  camera: CameraFeed;
  /** The pop-out has settled (f36); the Local bobs from here on. */
  onSettled: () => void;
};

type Viro3DObjectAnimation = NonNullable<React.ComponentProps<typeof Viro3DObject>["animation"]>;

/**
 * The GLB's clips as the 3D object's `animation`: `idle` loops, and `happy` plays once. Viro cuts into a running clip
 * only for an `interruptible` one (`VRTManagedAnimation` in https://github.com/ReactVision/viro), which `happy` is.
 */
const CLIP_ANIMATIONS: Record<Clip, Viro3DObjectAnimation> = {
  idle: { name: "idle", run: true, loop: true },
  happy: { name: "happy", run: true, loop: false, interruptible: true },
};

/** Real time, for the clips. */
const CLOCK: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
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
 * The outer node (`FacingNode`) scales it to `LOCAL_SCALE` and turns about y to face the camera, so its `z` points from
 * the anchor to the camera; the inner node plays the pop-out keyframes, then the bob, while the GLB plays its `idle` and
 * now and then its `happy` (#496). Until the GLB has loaded the Local stays hidden at scale 0.
 */
export function PopoutNode({ anchor, model, localId, voice, tier, camera, onSettled }: Props) {
  const [failed, setFailed] = useState(false);
  const standIn = model === undefined || failed;
  const [phase, setPhase] = useState<Phase>(standIn ? "popping" : "loading");
  const landed = phase === "idle";
  const pose = landed ? POPOUT_REST : POPOUT_START;
  const clip = useClips(localId, landed, !standIn && hasHappy(model));

  return (
    <FacingNode anchor={anchor} camera={camera} facing={landed} localId={localId}>
      <ViroNode
        position={pose.position}
        scale={pose.scale}
        rotation={pose.rotation}
        animation={
          landed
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
            animation={clip}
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
    </FacingNode>
  );
}

/**
 * The GLB's clips once the pop-out has `landed`, as the 3D object's `animation` (#496): `idle`, and now and then
 * `happy`; none before, none with reduce motion, and none for a GLB without them (`withClips`).
 */
function useClips(localId: string, landed: boolean, withClips: boolean): Viro3DObjectAnimation | undefined {
  const [clip, setClip] = useState<Clip | null>(null);
  const [clips] = useState(() => createLocalClips({ localId, clock: CLOCK, random: Math.random, play: setClip }));
  const reduceMotion = !useMotion().loops;
  useEffect(() => () => clips.stop(), [clips]);
  useEffect(() => {
    clips.setReduceMotion(reduceMotion);
  }, [clips, reduceMotion]);
  useEffect(() => {
    if (landed) clips.landed(withClips);
  }, [clips, landed, withClips]);
  return clip === null ? undefined : { ...CLIP_ANIMATIONS[clip], onFinish: clips.finished };
}

/** Where a Local turns: under Viro's `billboardY` (`billboard`), or by its own `yaw` (degrees about y). */
type Turn = { yaw: number; billboard: boolean };

type FacingProps = { anchor: Marker["anchor"]; camera: CameraFeed; facing: boolean; localId: string; children: ReactNode };

/**
 * The Local's anchor node, scaled to `LOCAL_SCALE`, with its `z` towards the camera across the floor. During the pop-out
 * Viro's `billboardY` keeps it there, so the keys play as before. Once `facing`, the Local turns itself from the
 * camera's position, eased and with a dead zone (#496), and only this node re-renders as it turns. Viro sets
 * `rotation` and `transformBehaviors` one at a time (`VRTNodeManager` in https://github.com/ReactVision/viro), so the
 * first yaw goes in under the billboard and the billboard comes off with the next: no frame shows the Local unturned.
 */
function FacingNode({ anchor, camera, facing, localId, children }: FacingProps) {
  const [turn, setTurn] = useState<Turn | null>(null);
  useEffect(() => {
    if (!facing) return;
    const toCamera = createFacing(anchor);
    let first = true;
    return camera.subscribe((at, now) => {
      const yaw = toCamera.update(at, now);
      if (yaw === null) return;
      if (first) console.log(`AR-ALIVE ${localId} turns to face the camera`);
      first = false;
      setTurn((t) => (t?.yaw === yaw && !t.billboard ? t : { yaw, billboard: t === null }));
    });
  }, [anchor, camera, facing, localId]);
  return (
    <ViroNode
      position={anchor}
      scale={[LOCAL_SCALE, LOCAL_SCALE, LOCAL_SCALE]}
      rotation={[0, turn?.yaw ?? 0, 0]}
      transformBehaviors={turn === null || turn.billboard ? ["billboardY"] : []}
    >
      {children}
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
