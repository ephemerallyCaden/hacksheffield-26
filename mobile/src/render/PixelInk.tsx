import { FilterMode, Group, MipmapMode, Skia, type SkPicture, type SkRuntimeEffect } from "@shopify/react-native-skia";
import React, { useMemo, type ReactNode } from "react";
import { PixelRatio } from "react-native";
import { artLayer, FOG_DEFAULTS, type Mapping, POST_DEFAULTS, postUniforms, type PostParams } from "./post";
import { useReleaseReplaced } from "./release";
import { PIXEL_INK } from "./shader";

function compile(): SkRuntimeEffect | null {
  let problem = "";
  try {
    const effect = Skia.RuntimeEffect.Make(PIXEL_INK);
    if (effect) return effect;
  } catch (error) {
    problem = `: ${String(error)}`;
  }
  console.warn(`The world post-process didn't compile, so the world is drawn without it${problem}`);
  return null;
}

const EFFECT = compile();

type PixelInkProps = Pick<PostParams, "pixelSize" | "ink"> &
  Partial<Pick<PostParams, "outlineWidth" | "edgeThreshold">> & {
    /** The canvas, in dp. */
    size: { width: number; height: number };
    /** A point of the world on screen, in dp (the board's origin), which the art-pixel grid moves with. */
    anchor: { x: number; y: number };
    /**
     * The ID layer: the same world in the children's coordinates (dp), each object in its ID colour (post.ts →
     * `idColour`), the ground left empty. Without it, the ink follows the world's colours and coverage.
     */
    ids?: SkPicture | null;
    /**
     * The fog of war (#312), in the children's coordinates too: `mask`, opaque where the fog covers, and `streets`, the
     * real streets' coverage as alpha. Fogged blocks are paper with the streets in soft grey, never inked.
     */
    fog?: { mask: SkPicture; streets: SkPicture } | null;
    /** How long the fog has been moving, in seconds (#386): its edge breathes and its paper drifts. 0 holds it still. */
    time?: number;
    children: ReactNode;
  };

/**
 * Its children, the world layer, drawn smooth into one layer and then pixelated and inked in a single pass (shader.ts).
 * The layer is at art-pixel resolution (post.ts → `artLayer`), one pixel per art pixel, the world drawn into it at
 * that scale, and the inked result blown up to the screen with nearest sampling, each art pixel over its block of
 * device pixels; so are the ID layer and the fog's masks. Skia sizes the layer from the blow-up's input, a ninth of the
 * screen's pixels at 3 device pixels per art pixel, not the whole screen. Its paint is made again only when a
 * parameter or the ID layer changes, and with the anchor on whole art pixels (`snapToArtPixel`) panning doesn't change
 * one.
 */
export function PixelInk({
  size: { width, height },
  anchor,
  pixelSize,
  ink,
  outlineWidth = POST_DEFAULTS.outlineWidth,
  edgeThreshold = POST_DEFAULTS.edgeThreshold,
  ids,
  fog,
  time = 0,
  children,
}: PixelInkProps) {
  const ratio = PixelRatio.get();
  const art = useMemo(() => artLayer({ width, height }, anchor, pixelSize, ratio), [width, height, anchor.x, anchor.y, pixelSize, ratio]);
  // The ID layer and the fog's masks in the layer's pixels: made again when they or the layer change, not at the fog's
  // tick.
  const inputs = useMemo(() => {
    const input = (picture: SkPicture | null | undefined) => (picture ? inLayer(picture, art.size, art.toLayer) : null);
    return [input(ids), input(fog?.mask), input(fog?.streets)];
  }, [art, ids, fog]);
  const post = useMemo(() => {
    if (!EFFECT) return null;
    const { size, toScreen, boardCell } = art;
    const params = { pixelSize: 1, outlineWidth, edgeThreshold, ink };
    const uniforms = postUniforms({ width: size[0], height: size[1] }, [0, 0], params, 1, Boolean(ids), fog ? { ...FOG_DEFAULTS, time, boardCell } : null);
    const builder = Skia.RuntimeShaderBuilder(EFFECT);
    for (const [name, value] of Object.entries(uniforms)) builder.setUniform(name, value);
    const children = ["world", "ids", "fog", "streets"];
    // How far from a pixel the shader reads: the centre of a block up to two blocks away.
    const inked = Skia.ImageFilter.MakeRuntimeShaderWithChildren(builder, 3, children, [null, ...inputs.map((input) => input?.filter ?? null)]);
    const upscale = matrixOf(toScreen);
    const blownUp = Skia.ImageFilter.MakeMatrixTransform(upscale, FilterMode.Nearest, MipmapMode.None, inked);
    const paint = Skia.Paint();
    paint.setImageFilter(blownUp);
    return { paint, parts: [builder, inked, upscale, blownUp] };
  }, [art, inputs, outlineWidth, edgeThreshold, ink, ids, fog, time]);
  const toLayer = useMemo(() => matrixOf(art.toLayer), [art]);
  // The paint is made again at every tick of the fog's clock (#467).
  useReleaseReplaced(...inputs.flatMap((input) => [input?.picture, input?.filter]), post?.paint, ...(post?.parts ?? []), toLayer);

  if (!post) return <>{children}</>;
  // The canvas is in dp; the layer is saved at the identity, in device pixels, and the world drawn into it in dp at
  // art-pixel scale.
  return (
    <Group transform={[{ scale: 1 / ratio }]}>
      <Group layer={post.paint} matrix={toLayer}>
        {children}
      </Group>
    </Group>
  );
}

/** A `Mapping` as a Skia matrix. */
const matrixOf = ({ scale, translate: [x, y] }: Mapping) => Skia.Matrix([scale, 0, x, 0, scale, y, 0, 0, 1]);

/** A layer for the filter (the ID layer, or the fog's masks), in dp, as its input in the art-pixel layer's pixels. */
function inLayer(picture: SkPicture, size: [number, number], toLayer: Mapping) {
  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, size[0], size[1]));
  canvas.concat(matrixOf(toLayer));
  canvas.drawPicture(picture);
  const recorded = recorder.finishRecordingAsPicture();
  return { picture: recorded, filter: Skia.ImageFilter.MakePicture(recorded) };
}
