import { Atlas, Canvas, FilterMode, Fill, Group, MipmapMode, Skia, rect, type SkImage } from "@shopify/react-native-skia";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, type StyleProp, type ViewStyle } from "react-native";
import boardJson from "../../assets/map/demo-board.json";
import atlasJson from "../../assets/map/tiles.json";
import { PixelInk } from "../render/PixelInk";
import type { Atlas as TileAtlas, Board } from "./board";
import type { Sprite } from "./draw";
import { leanTarget, springStep, sway, type GrassClump, type Spring } from "./grass";

// The board is drawn smooth; the app's post-process pixelates and inks it (#241, MAP-STYLE.md rule 9).
const SMOOTH = { filter: FilterMode.Linear, mipmap: MipmapMode.None };

const atlas = atlasJson as TileAtlas;
const GRASS: GrassClump[] = (boardJson as Board).grass ?? [];
const CLUMPS = atlas.sprites?.["tall-grass"] ?? [];
const [PIVOT_X, PIVOT_Y] = atlas.anchor;
// Tall grass leans away from the player within REACH metres of ground; a row up the screen is 1 / SQUASH as far.
const REACH = 0.11 * atlasJson.pixelsPerMetre;
const SQUASH = atlas.board.row / (Math.sqrt(3) * (atlasJson.hex.width / 2));

/** Frames of `image` in one draw call. */
function Sprites({ image, sprites }: { image: SkImage; sprites: Sprite[] }) {
  const { rects, transforms } = useMemo(
    () => ({ rects: sprites.map(({ rect: r }) => rect(r.x, r.y, r.w, r.h)), transforms: sprites.map(({ x, y, scale = 1 }) => Skia.RSXform(scale, 0, x, y)) }),
    [sprites],
  );
  return <Atlas image={image} sprites={rects} transforms={transforms} sampling={SMOOTH} />;
}

/** Clumps of tall grass in one draw call, each turned by its angle in `angles` (radians) about its base. */
function Grass({ image, clumps, angles }: { image: SkImage; clumps: GrassClump[]; angles: ReadonlyMap<GrassClump, number> }) {
  const rects = useMemo(() => clumps.map(({ variant }) => rect(CLUMPS[variant].x, CLUMPS[variant].y, CLUMPS[variant].w, CLUMPS[variant].h)), [clumps]);
  const transforms = clumps.map((clump) => Skia.RSXformFromRadians(clump.scale, angles.get(clump) ?? 0, clump.x, clump.y, PIVOT_X, PIVOT_Y));
  return <Atlas image={image} sprites={rects} transforms={transforms} sampling={SMOOTH} />;
}

// The grass moves at about 30 frames a second (ANIMATION.md → timing); under reduced motion it stands upright.
const FRAME_MS = 33;
const UPRIGHT: ReadonlyMap<GrassClump, number> = new Map();

/**
 * Each clump's lean, on its spring: away from the player at `walker` within reach, then back once they've passed (a
 * short trail as it settles), plus a gentle idle sway. None at all when `still` (reduced motion).
 */
function useGrassAngles(walker: { x: number; base: number } | undefined, still: boolean): ReadonlyMap<GrassClump, number> {
  const [angles, setAngles] = useState<ReadonlyMap<GrassClump, number>>(new Map());
  const walking = useRef(walker);
  useEffect(() => {
    walking.current = walker;
  }, [walker]);
  useEffect(() => {
    if (still || !GRASS.length) return;
    const springs = new Map<GrassClump, Spring>();
    let [last, frame] = [Date.now(), 0];
    const tick = () => {
      const now = Date.now();
      if (now - last >= FRAME_MS) {
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        const next = new Map<GrassClump, number>();
        for (const clump of GRASS) {
          const target = leanTarget(clump, walking.current ?? null, REACH, SQUASH) + sway(clump, now);
          const state = springStep(springs.get(clump) ?? { angle: 0, velocity: 0 }, target, dt);
          springs.set(clump, state);
          next.set(clump, state.angle);
        }
        setAngles(next);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [still]);
  return still ? UPRIGHT : angles;
}

/** Whether the phone asks for reduced motion, kept up to date. */
function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => subscription.remove();
  }, []);
  return reduce;
}

type MapBoardProps = {
  tiles: SkImage;
  figure: SkImage;
  layers: { behind: Sprite[]; front: Sprite[]; grass: { behind: GrassClump[]; front: GrassClump[] } };
  player: Sprite;
  /** The player's point on the board (from `locate`), which the tall grass parts round. */
  walker?: { x: number; base: number };
  background: string;
  /** Screen points per board pixel, and where the board's origin sits on screen. */
  zoom: number;
  offset: { x: number; y: number };
  /** The canvas in dp, the art pixel in dp, and the ink, for the world's post-process (../render/PixelInk). */
  size: { width: number; height: number };
  pixelSize: number;
  ink: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * The hex board from the tile atlas, with the player drawn between the hexes behind it and those in front, and the
 * tall grass leaning away from the player on springs, swaying gently, and still when the phone asks for reduced motion,
 * pixelated and inked as one world layer.
 */
export function MapBoard({ tiles, figure, layers, player, walker, background, zoom, offset, size, pixelSize, ink, style }: MapBoardProps) {
  const angles = useGrassAngles(walker, useReduceMotion());
  return (
    <Canvas style={style} accessibilityLabel="Map of the demo area">
      <Fill color={background} />
      <PixelInk size={size} anchor={offset} pixelSize={pixelSize} ink={ink}>
        <Group transform={[{ translateX: offset.x }, { translateY: offset.y }, { scale: zoom }]}>
          <Sprites image={tiles} sprites={layers.behind} />
          <Grass image={tiles} clumps={layers.grass.behind} angles={angles} />
          <Sprites image={figure} sprites={[player]} />
          <Grass image={tiles} clumps={layers.grass.front} angles={angles} />
          <Sprites image={tiles} sprites={layers.front} />
        </Group>
      </PixelInk>
    </Canvas>
  );
}
