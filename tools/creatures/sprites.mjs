// Sprite sheets (#98): a creature's clips rendered in N directions from a top-down 3/4 camera, as pixel art for the
// 2D map. Same input, same bytes.
import * as THREE from "three";
import { rig } from "./animate.mjs";
import { bake } from "./bake.mjs";
import { toGlb } from "./export.mjs";
import { readModel } from "./model.mjs";
import { encodeRgbaPng } from "./png.mjs";
import { renderSprite } from "./render.mjs";

const COMPASS = { 4: ["s", "w", "n", "e"], 8: ["s", "sw", "w", "nw", "n", "ne", "e", "se"] };

/** Direction names, turning clockwise seen from above from "s" (facing the camera): compass points, else degrees. */
const directionNames = (count) => COMPASS[count] ?? Array.from({ length: count }, (_, d) => `${Math.round((d * 360) / count)}°`);

/** The screen axes of the sprite camera, looking down at `elevation` degrees from the south (+Z). */
export function screenAxes(elevation) {
  const tilt = THREE.MathUtils.degToRad(elevation);
  return { tilt, up: new THREE.Vector3(0, Math.cos(tilt), -Math.sin(tilt)) };
}

/**
 * Widens `extent` ({ min, max } in screen metres: x right, y up) to take in everything `object` bakes to, as the
 * sprite camera at `elevation` sees it.
 */
export function addToExtent(extent, object, elevation) {
  const { up } = screenAxes(elevation);
  const point = new THREE.Vector3();
  const { body, face } = bake(object, { paint: false });
  for (const { geometry } of [...body, ...face]) {
    const position = geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      const y = point.dot(up);
      const { min, max } = extent;
      [min.x, min.y, max.x, max.y] = [Math.min(min.x, point.x), Math.min(min.y, y), Math.max(max.x, point.x), Math.max(max.y, y)];
    }
  }
}

/** Transparent pixels kept round a packed frame, so linear sampling at its edge never reads its neighbour's. */
const GUTTER = 2;
/** Packed sheets are this many pixels wide, at most, the narrowest that gives the smallest sheet winning. */
const PACK_WIDTHS = [256, 512, 1024, 2048, 4096];

/**
 * The box [x0, y0, x1, y1] round every opaque pixel of the `width` × `height` RGBA `frames`, `GUTTER` pixels wider on
 * each side, within the frame.
 */
function opaqueBox(frames, width, height) {
  const box = [width, height, 0, 0];
  for (const pixels of frames) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!pixels[(y * width + x) * 4 + 3]) continue;
        [box[0], box[1], box[2], box[3]] = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x + 1), Math.max(box[3], y + 1)];
      }
    }
  }
  if (box[2] <= box[0]) return [0, 0, 1, 1];
  return [Math.max(0, box[0] - GUTTER), Math.max(0, box[1] - GUTTER), Math.min(width, box[2] + GUTTER), Math.min(height, box[3] + GUTTER)];
}

/**
 * Shelf-packs `sizes` ([w, h], in order) into rows of a sheet at each of PACK_WIDTHS, tallest first, and keeps the
 * smallest sheet (then the squarer one). Returns { width, height, at: [x, y] for each size }.
 */
function shelfPack(sizes) {
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b][1] - sizes[a][1] || a - b);
  let best = null;
  for (const width of PACK_WIDTHS) {
    if (sizes.some(([w]) => w > width)) continue;
    const at = [];
    let [x, y, shelf] = [0, 0, 0];
    for (const i of order) {
      const [w, h] = sizes[i];
      if (x + w > width) [x, y, shelf] = [0, y + shelf, 0];
      at[i] = [x, y];
      [x, shelf] = [x + w, Math.max(shelf, h)];
    }
    const height = y + shelf;
    const better = !best || width * height < best.width * best.height || (width * height === best.width * best.height && Math.max(width, height) < Math.max(best.width, best.height));
    if (better) best = { width, height, at };
  }
  return best;
}

/** An empty screen extent, for addToExtent. */
export const emptyExtent = () => ({ min: { x: Infinity, y: Infinity }, max: { x: -Infinity, y: -Infinity } });

/**
 * The sprite camera: orthographic, looking at the origin from the south at `elevation` degrees, `metresPerPixel` to
 * the pixel, with the origin at pixel `anchor` of a `width` × `height` frame. `reach` (metres) keeps it clear of
 * everything it frames.
 */
export function spriteCamera({ elevation, anchor, width, height, metresPerPixel, reach }) {
  const { tilt, up } = screenAxes(elevation);
  const [left, top] = [-anchor[0] * metresPerPixel, anchor[1] * metresPerPixel];
  const camera = new THREE.OrthographicCamera(left, left + width * metresPerPixel, top, top - height * metresPerPixel, 0.01, reach * 2);
  camera.up.copy(up);
  camera.position.set(0, Math.sin(tilt), Math.cos(tilt)).multiplyScalar(reach);
  camera.lookAt(0, 0, 0);
  return camera;
}

/**
 * The orthographic camera that frames shots the same way: at a scale that fits the screen extent (`min`, `max`) into
 * `fill` of the `width` × `height` frame, outline included, and always with room for the outline, nudged so the
 * creature's origin lands on a whole pixel. Returns the camera, the origin's pixel, the scale (metres per pixel) and
 * the extent's radius in metres.
 */
function framing({ min, max }, { width, height, elevation, outline }, fill = 1) {
  const pad = outline + 1;
  const room = (size) => Math.min(fill * size - 2 * outline, size - 2 * pad);
  const span = Math.max(max.x - min.x, max.y - min.y);
  const metresPerPixel = Math.max((max.x - min.x) / room(width), (max.y - min.y) / room(height), 1e-4);
  const [middleX, middleY] = [(min.x + max.x) / 2, (min.y + max.y) / 2];
  const anchor = [Math.round(width / 2 - middleX / metresPerPixel), Math.round(height / 2 + middleY / metresPerPixel)];
  const camera = spriteCamera({ elevation, anchor, width, height, metresPerPixel, reach: span * 4 + 1 });
  return { camera, anchor, metresPerPixel, radius: span / 2 };
}

/**
 * The sprite sheet of `creature` ({ meta, object, clips }) in `style.sprites`: one row per clip and direction, one
 * column per frame. Returns { png, json }: an RGBA PNG (clear background; nearest pixels and an ink outline, or with
 * `style.sprites.smooth` box-filtered edges and no ink, for the app's post-process) and a JSON
 * of the frame size, the pixel density (pixels per metre, which the map's tiles match), direction names, the
 * origin's pixel in a frame (where the creature stands) and, per clip, its fps, whether it loops, its own scale and
 * anchor, and each frame's rect, by direction then frame. With `style.sprites.framing: "clip"`, each clip is framed on
 * its own, at one scale for all its frames and directions, to fill `fill` of the frame (a clip that jumps keeps its
 * headroom); the sheet-wide scale and anchor are then left out. With `style.sprites.pack`, each frame is trimmed to the
 * opaque bounds (plus a 2 px clear gutter) of every frame sharing its anchor, its clip's with "clip" framing, and the
 * frames are shelf-packed, tallest first, into the smallest sheet up to 4096 px wide; the anchors are then pixels of the
 * trimmed frames, and `size` stays the frame as rendered.
 */
export async function spriteSheet({ meta, object, clips }, style) {
  // Smooth frames carry no ink, so they need no room for it.
  const settings = style.sprites.smooth ? { ...style.sprites, outline: 0 } : style.sprites;
  const { directions, width, height } = settings;
  const { frames, apply } = rig(object, clips);
  const world = new THREE.Group();
  const turntable = new THREE.Group();
  world.add(turntable.add(object));
  /** Poses the creature for every shot in turn and calls `visit` with the shot's clip, sheet row and frame. */
  async function eachShot(visit) {
    for (const [index, name] of Object.keys(clips).entries()) {
      const poses = frames(name);
      for (let direction = 0; direction < directions; direction++) {
        for (const [f, pose] of poses.entries()) {
          apply(pose);
          turntable.rotation.y = (-direction * 2 * Math.PI) / directions;
          await visit({ name, direction, row: index * directions + direction, f });
        }
      }
    }
  }

  // Two passes, so no shot is kept: where every shot reaches on screen, then each shot rendered into the sheet.
  const perClip = settings.framing === "clip";
  const whole = emptyExtent();
  const extents = new Map(Object.keys(clips).map((name) => [name, perClip ? emptyExtent() : whole]));
  await eachShot(({ name }) => addToExtent(extents.get(name), world, settings.elevation));
  const sheetFraming = perClip ? null : framing(whole, settings);
  const framings = new Map(Object.keys(clips).map((name) => [name, sheetFraming ?? framing(extents.get(name), settings, settings.fill)]));
  const ink = style.palette[style.outline.color];
  const shots = [];
  await eachShot(async ({ name, direction, row, f }) => {
    const { camera, radius } = framings.get(name);
    const model = await readModel(new Uint8Array(await toGlb(world, meta)));
    shots.push({ name, direction, row, f, pixels: renderSprite(model, camera, settings, ink, radius) });
  });

  // Where each shot goes: a grid cell, one row per clip and direction; or, packed, its frame trimmed to the bounds of
  // everything sharing its anchor (its clip with "clip" framing, else the whole sheet) and shelf-packed.
  const scopeOf = (name) => (perClip ? name : "");
  const boxes = new Map();
  if (settings.pack) {
    for (const scope of new Set(shots.map(({ name }) => scopeOf(name)))) {
      boxes.set(scope, opaqueBox(shots.filter(({ name }) => scopeOf(name) === scope).map(({ pixels }) => pixels), width, height));
    }
  }
  const boxOf = (name) => boxes.get(scopeOf(name)) ?? [0, 0, width, height];
  const packed = settings.pack ? shelfPack(shots.map(({ name }) => [boxOf(name)[2] - boxOf(name)[0], boxOf(name)[3] - boxOf(name)[1]])) : null;
  const sheetWidth = packed?.width ?? Math.max(...Object.values(clips).map((clip) => clip.frames)) * width;
  const sheetHeight = packed?.height ?? Object.keys(clips).length * directions * height;
  const sheet = new Uint8Array(sheetWidth * sheetHeight * 4);
  /** A framing's scale, and its anchor in the frames of `name` (trimmed, when packed). */
  const scale = ({ metresPerPixel, anchor }, name) => {
    const [x0, y0] = boxOf(name);
    return { pixelsPerMetre: Number((1 / metresPerPixel).toFixed(3)), anchor: [anchor[0] - x0, anchor[1] - y0] };
  };
  const layout = Object.fromEntries(
    Object.entries(clips).map(([name, clip]) => [name, { fps: clip.fps, loop: clip.loop, ...scale(framings.get(name), name), frames: Array.from({ length: directions }, () => []) }]),
  );
  shots.forEach(({ name, direction, row, f, pixels }, i) => {
    const [x0, y0, x1, y1] = boxOf(name);
    const [x, y] = packed?.at[i] ?? [f * width, row * height];
    const rect = { x, y, w: x1 - x0, h: y1 - y0 };
    for (let line = 0; line < rect.h; line++) {
      const from = ((y0 + line) * width + x0) * 4;
      sheet.set(pixels.subarray(from, from + rect.w * 4), ((rect.y + line) * sheetWidth + rect.x) * 4);
    }
    layout[name].frames[direction][f] = rect;
  });
  const { pixelsPerMetre, anchor } = sheetFraming ? scale(sheetFraming, Object.keys(clips)[0]) : {};
  const json = { id: meta.id, size: [width, height], pixelsPerMetre, directions: directionNames(directions), anchor, clips: layout };
  return { png: encodeRgbaPng(sheetWidth, sheetHeight, sheet), json: `${JSON.stringify(json, null, 2)}\n` };
}
