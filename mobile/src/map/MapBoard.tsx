import {
  AlphaType,
  Atlas,
  BlendMode,
  ColorType,
  Canvas,
  Circle,
  FilterMode,
  Fill,
  Group,
  MipmapMode,
  Rect,
  Skia,
  rect,
  useImage,
  type SkCanvas,
  type SkImage,
  type SkPicture,
  type SkRSXform,
  type SkRect,
} from "@shopify/react-native-skia";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, type StyleProp, type ViewStyle } from "react-native";
import mapPalette from "../../../design/map/map-style.json";
import boardJson from "../../assets/map/demo-board.json";
import atlasJson from "../../assets/map/tiles.json";
import { PixelInk } from "../render/PixelInk";
import { idColour, POST_DEFAULTS } from "../render/post";
import { useReleaseOnUnmount } from "../render/release";
import type { Atlas as TileAtlas, Board } from "./board";
import { drawIds, type IdDraw, type Sprite } from "./draw";
import { fogField } from "./fog";
import { createParticles, stepParticles, type AmbientScene, type Particle } from "./particles";
import { leanMoved, leanTarget, springStep, sway, windAngle, type GrassClump, type Spring } from "./grass";

// The board is drawn smooth; the app's post-process pixelates and inks it (#241, MAP-STYLE.md rule 9).
const SMOOTH = { filter: FilterMode.Linear, mipmap: MipmapMode.None };

const atlas = atlasJson as TileAtlas;
const GRASS: GrassClump[] = (boardJson as Board).grass ?? [];
const BOARD_SIZE = (boardJson as Board).size;
// The fog of war (#312): its masks over the board, `scale` board px a pixel, and a hex's shape on screen for them.
const STREETS = atlas.streets;
const HEX_SHAPE = { radius: atlasJson.hex.width / 2, squash: atlas.board.row / (Math.sqrt(3) * (atlasJson.hex.width / 2)) };
// With the fog, unrevealed hexes are blank paper: their fog and its hatched edge aren't drawn.
const FOG_FRAMES = new Set([...atlas.overlays.fog, ...atlas.overlays["fog-edge"]]);
const MARK_FRAMES = new Set([...(atlas.overlays.hint ?? []), ...(atlas.overlays.deadzone ?? [])]);
const HINT_FRAMES = new Set(atlas.overlays.hint ?? []);
// Leaves and petals drift over these terrains (#386).
const GREEN = new Set(["grass", "woodland", "moor", "field"]);
const BOARD_HEXES = (boardJson as Board).hexes;
const CLUMPS = atlas.sprites?.["tall-grass"] ?? [];
const [PIVOT_X, PIVOT_Y] = atlas.anchor;
// Tall grass leans away from the player within REACH metres of ground; a row up the screen is 1 / SQUASH as far.
const REACH = 0.11 * atlasJson.pixelsPerMetre;
const SQUASH = atlas.board.row / (Math.sqrt(3) * (atlasJson.hex.width / 2));
// The ID layer redraws the grass once a clump's tip (tall-grass blades stand under CLUMP_HEIGHT metres) has moved half
// an art pixel: SETTLE radians.
const CLUMP_HEIGHT = 0.1;
const SETTLE = atlasJson.hex.width / POST_DEFAULTS.artPixelsPerHex / 2 / (CLUMP_HEIGHT * atlasJson.pixelsPerMetre);

/** A sprite's place: a tree (#403) leans in the wind `time` seconds in about its base, unless `still`. */
const placeOf = ({ x, y, scale = 1, sway: swaying }: Sprite, time: number, still: boolean): SkRSXform =>
  swaying ? Skia.RSXformFromRadians(scale, windAngle(swaying, time, still), swaying.x, swaying.y, PIVOT_X, PIVOT_Y) : Skia.RSXform(scale, 0, x, y);

/** Frames of `image` in one draw call, the trees among them swaying at `time`. */
function Sprites({ image, sprites, time = 0, still = true }: { image: SkImage; sprites: Sprite[]; time?: number; still?: boolean }) {
  const rects = useMemo(() => sprites.map(({ rect: r }) => rect(r.x, r.y, r.w, r.h)), [sprites]);
  const transforms = useMemo(() => sprites.map((sprite) => placeOf(sprite, time, still)), [sprites, time, still]);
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
 * The world's motion, one frame loop for all of it (#386), none at all when `still` (reduced motion):
 * - `angles`: each clump's lean, on its spring, away from the player at `walker` within reach, then back once they've
 *   passed (a short trail as it settles), plus a gentle idle sway; `settled` is the same, changing only once a clump
 *   has turned SETTLE further, for the ID layer;
 * - `particles`: the ambient particles' pool, stepped each frame from `scene` (its walker set here, as the player walks);
 * - `time`: how long the world has been moving, in FOG_TICK steps, for the fog's drift and breathing.
 */
function useWorldMotion(
  walker: { x: number; y?: number; base: number } | undefined,
  still: boolean,
  scene: { current: AmbientScene },
): { angles: ReadonlyMap<GrassClump, number>; settled: ReadonlyMap<GrassClump, number>; particles: readonly Particle[]; time: number } {
  const [angles, setAngles] = useState<ReadonlyMap<GrassClump, number>>(new Map());
  const [settled, setSettled] = useState<ReadonlyMap<GrassClump, number>>(new Map());
  const [time, setTime] = useState(0);
  const [particles] = useState(createParticles);
  const walking = useRef(walker);
  useEffect(() => {
    walking.current = walker;
  }, [walker]);
  useEffect(() => {
    if (still) {
      stepParticles(particles, 0, scene.current, Math.random, true);
      return;
    }
    const springs = new Map<GrassClump, Spring>();
    const start = Date.now();
    let [last, frame, kept, clock] = [start, 0, new Map() as ReadonlyMap<GrassClump, number>, 0];
    let [lastX, lastBase] = [walking.current?.x ?? 0, walking.current?.base ?? 0];
    const feet = { x: 0, y: 0, moving: false };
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
        if (leanMoved(kept, next, SETTLE)) {
          kept = next;
          setSettled(next);
        }
        // The player's feet, kicking up dust while they move.
        const at = walking.current;
        if (at) {
          feet.moving = Math.hypot(at.x - lastX, at.base - lastBase) > 0.2;
          feet.x = at.x;
          feet.y = at.y ?? at.base;
          lastX = at.x;
          lastBase = at.base;
        }
        scene.current.walker = at ? feet : null;
        stepParticles(particles, dt, scene.current, Math.random, false);
        const tock = Math.floor((now - start) / FOG_TICK);
        if (tock !== clock) {
          clock = tock;
          setTime((tock * FOG_TICK) / 1000);
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [still, particles, scene]);
  return still ? { angles: UPRIGHT, settled: UPRIGHT, particles, time: 0 } : { angles, settled, particles, time };
}

// The fog's drift and breathing are slow: its clock moves a step every FOG_TICK ms, which rebuilds the post-process.
const FOG_TICK = 250;
// The ambient particles' colours (from the palette, never grey: P3) and their art pixel in board px.
const { ramps } = mapPalette;
const ART = atlasJson.hex.width / POST_DEFAULTS.artPixelsPerHex;

/** The ambient particles drawn in the world layer, pixelated with it but not inked: leaves and petals, puffs, dust. */
function Particles({ pool }: { pool: readonly Particle[] }) {
  return (
    <>
      {pool.map((p, i) => {
        if (!p.alive || p.kind === "firefly") return null;
        const fade = 1 - p.age / p.life;
        if (p.kind === "leaf") {
          const sway = Math.sin(p.age * 2.2 + p.seed * 6.3) * 3 * ART;
          return <Rect key={i} x={p.x + sway} y={p.y} width={3 * ART} height={2 * ART} color={p.seed < 0.5 ? ramps.flower.light : ramps.shrub.light} opacity={Math.min(1, fade * 3)} />;
        }
        if (p.kind === "puff") return <Circle key={i} cx={p.x} cy={p.y} r={(3 + 2 * (p.age / p.life)) * ART} color={ramps.render.light} opacity={0.85 * fade} />;
        return <Circle key={i} cx={p.x} cy={p.y} r={1.5 * ART} color={ramps.cobble.light} opacity={0.9 * fade} />;
      })}
    </>
  );
}

/**
 * The fireflies over the hint hexes, crisp over the post-processed world so the fog never hides them, on the art grid:
 * a pale core in a warm halo, twinkling.
 */
function Fireflies({ pool }: { pool: readonly Particle[] }) {
  return (
    <>
      {pool.map((p, i) => {
        if (!p.alive || p.kind !== "firefly") return null;
        const glow = (0.55 + 0.45 * Math.sin(p.age * 5 + p.seed * 6.3)) * Math.min(1, (p.life - p.age) * 2, p.age * 2);
        const [x, y] = [Math.round(p.x / ART) * ART, Math.round(p.y / ART) * ART];
        return (
          <Group key={i}>
            <Rect x={x - ART} y={y - ART} width={4 * ART} height={4 * ART} color={ramps.highlight.shade} opacity={0.35 * glow} />
            <Rect x={x} y={y} width={2 * ART} height={2 * ART} color={ramps.highlight.light} opacity={glow} />
          </Group>
        );
      })}
    </>
  );
}

// The ID layer (../render/PixelInk → `ids`): pieces of several objects come from the ID atlas, sampled nearest so two
// IDs never blend; one object from its own image, its alpha snapped at a half (Skia's colour matrix, alpha × 255 − 127);
// the fog from its own image, nearest, so the IDs it clears are cleared whole.
const NEAREST = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };
const SNAP = Skia.ColorFilter.MakeMatrix([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 255, -127]);

/** Consecutive sprites the ID layer draws the same way, from one image: one drawAtlas call. */
type IdRun = { image: SkImage; draw: NonNullable<IdDraw>; rects: SkRect[]; transforms: SkRSXform[]; colours: Float32Array[] };

/** Groups `entries` ([image, plan, rect, transform] each) into runs, in order, leaving out what the plan doesn't draw. */
function idRuns(entries: [SkImage, IdDraw, SkRect, SkRSXform][]): IdRun[] {
  const runs: IdRun[] = [];
  const how = (draw: NonNullable<IdDraw>) => ("blend" in draw ? draw.blend : `${draw.source}:${draw.colorBlend}`);
  for (const [image, draw, r, transform] of entries) {
    if (!draw) continue;
    let run = runs.at(-1);
    if (!run || run.image !== image || how(run.draw) !== how(draw)) runs.push((run = { image, draw, rects: [], transforms: [], colours: [] }));
    run.rects.push(r);
    run.transforms.push(transform);
    if ("colour" in draw) run.colours.push(Float32Array.from([...idColour(draw.colour).map((c) => c / 255), 1]));
  }
  return runs;
}

function drawRuns(canvas: SkCanvas, runs: IdRun[]) {
  for (const { image, draw, rects, transforms, colours } of runs) {
    const paint = Skia.Paint();
    if ("blend" in draw) {
      paint.setBlendMode(BlendMode.DstOut);
      canvas.drawAtlas(image, rects, transforms, paint, undefined, undefined, NEAREST);
      continue;
    }
    if (draw.colorBlend === "dstIn") paint.setColorFilter(SNAP);
    const mode = draw.colorBlend === "modulate" ? BlendMode.Modulate : BlendMode.DstIn;
    canvas.drawAtlas(image, rects, transforms, paint, mode, colours, draw.source === "ids" ? NEAREST : SMOOTH);
  }
}

const spriteEntry = (image: SkImage, draw: IdDraw, sprite: Sprite, time = 0, still = true): [SkImage, IdDraw, SkRect, SkRSXform] => [
  image,
  draw,
  rect(sprite.rect.x, sprite.rect.y, sprite.rect.w, sprite.rect.h),
  placeOf(sprite, time, still),
];

/**
 * The ID layer for PixelInk, in the canvas's dp, as `drawIds` plans it: the board's sprites, its grass at `angles` and
 * the player with what it wears (one object), each object in its ID's colour. The board's part is recorded in board
 * pixels once per change, and only the camera's translate and zoom round it each time the camera moves. Null until the
 * ID atlas has loaded.
 */
function useIdLayer(
  images: { tiles: SkImage; ids: SkImage | null },
  layers: MapBoardProps["layers"],
  figures: Figure[],
  angles: ReadonlyMap<GrassClump, number>,
  camera: { zoom: number; offset: { x: number; y: number }; size: { width: number; height: number } },
  wind: { time: number; still: boolean },
): SkPicture | null {
  const { tiles, ids } = images;
  const { time, still } = wind;
  const plan = useMemo(() => drawIds(atlas, layers), [layers]);
  const board = useMemo(() => {
    if (!ids) return null;
    const from = (draw: IdDraw) => (draw?.source === "ids" ? ids : tiles);
    // The trees lean as the colour layer's do: at the fog's clock, so the two match (#403).
    const behind = idRuns(layers.behind.map((sprite, i) => spriteEntry(from(plan.behind[i]), plan.behind[i], sprite, time, still)));
    const front = idRuns(layers.front.map((sprite, i) => spriteEntry(from(plan.front[i]), plan.front[i], sprite, time, still)));
    return { behind, front };
  }, [ids, tiles, layers, plan, time, still]);
  const world = useMemo(() => {
    if (!board) return null;
    const clumps = (list: GrassClump[], draws: IdDraw[]) =>
      idRuns(
        list.map((clump, i) => [
          tiles,
          draws[i],
          rect(CLUMPS[clump.variant].x, CLUMPS[clump.variant].y, CLUMPS[clump.variant].w, CLUMPS[clump.variant].h),
          Skia.RSXformFromRadians(clump.scale, angles.get(clump) ?? 0, clump.x, clump.y, PIVOT_X, PIVOT_Y),
        ]),
      );
    // The board, and a frame round it for the pieces that overhang its edges.
    const [w, h] = atlas.frame;
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(-w, -h, BOARD_SIZE[0] + 2 * w, BOARD_SIZE[1] + 2 * h));
    drawRuns(canvas, board.behind);
    drawRuns(canvas, clumps(layers.grass.behind, plan.grass.behind));
    drawRuns(canvas, idRuns(figures.map(({ image, sprite }) => spriteEntry(image, plan.player, sprite))));
    drawRuns(canvas, clumps(layers.grass.front, plan.grass.front));
    drawRuns(canvas, board.front);
    return recorder.finishRecordingAsPicture();
  }, [board, tiles, layers, plan, figures, angles]);
  const { zoom, offset, size } = camera;
  return useMemo(() => {
    if (!world) return null;
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, size.width, size.height));
    canvas.translate(offset.x, offset.y);
    canvas.scale(zoom, zoom);
    canvas.drawPicture(world);
    return recorder.finishRecordingAsPicture();
  }, [world, zoom, offset.x, offset.y, size.width, size.height]);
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

/** An image drawn on the board as one sprite: the player's frame, or a cosmetic it wears. */
export type Figure = { image: SkImage; sprite: Sprite };

type MapBoardProps = {
  tiles: SkImage;
  figure: SkImage;
  layers: { behind: Sprite[]; front: Sprite[]; grass: { behind: GrassClump[]; front: GrassClump[] } };
  player: Sprite;
  /** What the player wears, back to front, drawn over it (#235). */
  worn?: Figure[];
  /** The player's point on the board (from `locate`), which the tall grass parts round. */
  walker?: { x: number; y?: number; base: number };
  /** The revealed hexes: with them, the rest are the fog of war's blank paper and real streets (#312). */
  revealed?: ReadonlySet<string>;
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
 * The fog of war for PixelInk (#312), in the canvas's dp: `mask` covers the canvas but the `revealed` hexes, their edge
 * left to the post-process to dither (fog.ts → fogField; its edge breathes), and never the player or a hint or dead-zone
 * marking; `streets` is the real streets'
 * coverage. Null without `revealed` or until the street mask has loaded.
 */
function useFog(
  revealed: ReadonlySet<string> | undefined,
  streets: SkImage | null,
  tiles: SkImage,
  layers: MapBoardProps["layers"],
  figures: Figure[],
  camera: { zoom: number; offset: { x: number; y: number }; size: { width: number; height: number } },
): { mask: SkPicture; streets: SkPicture } | null {
  const scale = STREETS?.scale ?? 1;
  const cleared = useMemo(() => {
    if (!revealed || !STREETS) return null;
    const { width, height, data } = fogField(boardJson as Board, HEX_SHAPE, revealed, scale, atlasJson.hex.width / POST_DEFAULTS.artPixelsPerHex);
    const pixels = new Uint8Array(width * height * 4);
    data.forEach((fogged, i) => (pixels[i * 4 + 3] = fogged));
    return Skia.Image.MakeImage({ width, height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Premul }, Skia.Data.fromBytes(pixels), width * 4);
  }, [revealed, scale]);
  useReleaseOnUnmount(cleared);
  const marks = useMemo(() => [...layers.behind, ...layers.front].filter((sprite) => MARK_FRAMES.has(sprite.rect)), [layers]);
  const { zoom, offset, size } = camera;
  return useMemo(() => {
    if (!cleared || !streets) return null;
    const bounds = Skia.XYWHRect(0, 0, size.width, size.height);
    const onBoard = (canvas: SkCanvas) => {
      canvas.translate(offset.x, offset.y);
      canvas.scale(zoom, zoom);
    };
    const recorder = Skia.PictureRecorder();
    const fog = recorder.beginRecording(bounds);
    fog.drawRect(bounds, Skia.Paint());
    onBoard(fog);
    fog.save();
    fog.scale(scale, scale);
    const replace = Skia.Paint();
    replace.setBlendMode(BlendMode.Src);
    fog.drawImage(cleared, 0, 0, replace);
    fog.restore();
    const cut = Skia.Paint();
    cut.setBlendMode(BlendMode.DstOut);
    const cutOut = (image: SkImage, sprites: Sprite[]) => {
      if (!sprites.length) return;
      fog.drawAtlas(image, sprites.map(({ rect: r }) => rect(r.x, r.y, r.w, r.h)), sprites.map(({ x, y, scale: s = 1 }) => Skia.RSXform(s, 0, x, y)), cut, undefined, undefined, NEAREST);
    };
    for (const { image, sprite } of figures) cutOut(image, [sprite]);
    cutOut(tiles, marks);
    const mask = recorder.finishRecordingAsPicture();
    const road = Skia.PictureRecorder();
    const roads = road.beginRecording(bounds);
    onBoard(roads);
    roads.scale(scale, scale);
    roads.drawImage(streets, 0, 0);
    return { mask, streets: road.finishRecordingAsPicture() };
  }, [cleared, streets, tiles, figures, marks, scale, zoom, offset.x, offset.y, size.width, size.height]);
}

/**
 * The hex board from the tile atlas, with the player drawn between the hexes behind it and those in front, and the
 * tall grass leaning away from the player on springs, swaying gently, and still when the phone asks for reduced motion,
 * pixelated and inked as one world layer.
 */
export function MapBoard({ tiles, figure, layers: drawn, player, worn, walker, revealed, background, zoom, offset, size, pixelSize, ink, style }: MapBoardProps) {
  const figures = useMemo(() => [{ image: figure, sprite: player }, ...(worn ?? [])], [figure, player, worn]);
  const streetImage = useImage(STREETS ? require("../../assets/map/streets.png") : null, () =>
    console.warn("The map's street mask didn't load, so unrevealed hexes keep the old fog"),
  );
  const fog = useFog(revealed, streetImage, tiles, drawn, figures, { zoom, offset, size });
  // With the fog of war, unrevealed hexes draw nothing of their own: the post-process paints them paper.
  const fogged = fog !== null;
  const layers = useMemo(() => {
    if (!fogged) return drawn;
    const plain = (sprites: Sprite[]) => sprites.filter((sprite) => !FOG_FRAMES.has(sprite.rect));
    return { ...drawn, behind: plain(drawn.behind), front: plain(drawn.front) };
  }, [drawn, fogged]);
  // Where the ambient particles start (#386): the revealed green and town hexes and the hint hexes, and the view.
  const scene = useRef<AmbientScene>({ view: { x: 0, y: 0, width: 0, height: 0 }, green: [], hints: [], town: [], walker: null });
  const [ax, ay] = atlas.anchor;
  const sources = useMemo(() => {
    const shown = BOARD_HEXES.filter((hex) => !revealed || revealed.has(hex.h3));
    return {
      green: shown.filter((hex) => GREEN.has(hex.terrain)).map((hex) => ({ x: hex.x, y: hex.y })),
      town: shown.filter((hex) => hex.terrain === "town").map((hex) => ({ x: hex.x, y: hex.y - 22 * ART })),
      hints: [...drawn.behind, ...drawn.front].filter((sprite) => HINT_FRAMES.has(sprite.rect)).map((sprite) => ({ x: sprite.x + ax, y: sprite.y + ay })),
    };
  }, [revealed, drawn, ax, ay]);
  useEffect(() => {
    Object.assign(scene.current, sources, { view: { x: -offset.x / zoom, y: -offset.y / zoom, width: size.width / zoom, height: size.height / zoom } });
  }, [sources, offset.x, offset.y, zoom, size.width, size.height]);
  const still = useReduceMotion();
  const { angles, settled, particles, time } = useWorldMotion(walker, still, scene);
  const tileIds = useImage(require("../../assets/map/tiles-ids.png"), () =>
    console.warn("The map's object-ID atlas didn't load, so its ink follows the world's colours instead"),
  );
  const ids = useIdLayer({ tiles, ids: tileIds }, layers, figures, settled, { zoom, offset, size }, { time, still });
  // The map's own images and pictures go when it does (#369), so AR has the memory.
  useReleaseOnUnmount(streetImage, tileIds, ids, fog?.mask, fog?.streets);
  return (
    <Canvas style={style} accessibilityLabel="Map of the demo area">
      <Fill color={background} />
      <PixelInk size={size} anchor={offset} pixelSize={pixelSize} ink={ink} ids={ids} fog={fog} time={time}>
        <Group transform={[{ translateX: offset.x }, { translateY: offset.y }, { scale: zoom }]}>
          <Sprites image={tiles} sprites={layers.behind} time={time} still={still} />
          <Grass image={tiles} clumps={layers.grass.behind} angles={angles} />
          {figures.map(({ image, sprite }, i) => (
            <Sprites key={i} image={image} sprites={[sprite]} />
          ))}
          <Grass image={tiles} clumps={layers.grass.front} angles={angles} />
          <Sprites image={tiles} sprites={layers.front} time={time} still={still} />
          <Particles pool={particles} />
        </Group>
      </PixelInk>
      <Group transform={[{ translateX: offset.x }, { translateY: offset.y }, { scale: zoom }]}>
        <Fireflies pool={particles} />
      </Group>
    </Canvas>
  );
}
