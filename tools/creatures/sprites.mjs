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
 * headroom); the sheet-wide scale and anchor are then left out.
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
  const sheetWidth = Math.max(...Object.values(clips).map((clip) => clip.frames)) * width;
  const sheetHeight = Object.keys(clips).length * directions * height;
  const sheet = new Uint8Array(sheetWidth * sheetHeight * 4);
  const ink = style.palette[style.outline.color];
  const scale = ({ metresPerPixel, anchor }) => ({ pixelsPerMetre: Number((1 / metresPerPixel).toFixed(3)), anchor });
  const layout = Object.fromEntries(
    Object.entries(clips).map(([name, clip]) => [name, { fps: clip.fps, loop: clip.loop, ...scale(framings.get(name)), frames: Array.from({ length: directions }, () => []) }]),
  );
  await eachShot(async ({ name, direction, row, f }) => {
    const rect = { x: f * width, y: row * height, w: width, h: height };
    const { camera, radius } = framings.get(name);
    const model = await readModel(new Uint8Array(await toGlb(world, meta)));
    const pixels = renderSprite(model, camera, settings, ink, radius);
    for (let line = 0; line < height; line++) {
      sheet.set(pixels.subarray(line * width * 4, (line + 1) * width * 4), ((rect.y + line) * sheetWidth + rect.x) * 4);
    }
    layout[name].frames[direction][f] = rect;
  });
  const { pixelsPerMetre, anchor } = sheetFraming ? scale(sheetFraming) : {};
  const json = { id: meta.id, size: [width, height], pixelsPerMetre, directions: directionNames(directions), anchor, clips: layout };
  return { png: encodeRgbaPng(sheetWidth, sheetHeight, sheet), json: `${JSON.stringify(json, null, 2)}\n` };
}
