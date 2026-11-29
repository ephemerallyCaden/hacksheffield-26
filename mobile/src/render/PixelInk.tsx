import { Group, Skia, type SkPicture, type SkRuntimeEffect } from "@shopify/react-native-skia";
import React, { useMemo, type ReactNode } from "react";
import { PixelRatio } from "react-native";
import { FOG_DEFAULTS, gridOrigin, POST_DEFAULTS, postUniforms, type PostParams } from "./post";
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
 * The layer is in device pixels, so the art pixel is a whole number of them. Its paint is made again only when a
 * parameter or the ID layer changes, and with the anchor on whole art pixels (`snapToArtPixel`) panning doesn't
 * change one.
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
  const [ox, oy] = gridOrigin(anchor, pixelSize, ratio);
  const layer = useMemo(() => {
    if (!EFFECT) return null;
    // The board's origin in art pixels, so the fog's noise stays on the board as it pans.
    const pixel = Math.max(1, Math.round(pixelSize * ratio));
    const boardCell: [number, number] = [Math.round((anchor.x * ratio - ox) / pixel), Math.round((anchor.y * ratio - oy) / pixel)];
    const uniforms = postUniforms({ width, height }, [ox, oy], { pixelSize, outlineWidth, edgeThreshold, ink }, ratio, Boolean(ids), fog ? { ...FOG_DEFAULTS, time, boardCell } : null);
    const builder = Skia.RuntimeShaderBuilder(EFFECT);
    for (const [name, value] of Object.entries(uniforms)) builder.setUniform(name, value);
    // How far from a pixel the shader reads: the centre of a block up to two blocks away.
    const reach = 3 * uniforms.pixelSize[0];
    const paint = Skia.Paint();
    const input = (picture: SkPicture | null | undefined) => (picture ? idFilter(picture, width, height, ratio) : null);
    const children = ["world", "ids", "fog", "streets"];
    paint.setImageFilter(Skia.ImageFilter.MakeRuntimeShaderWithChildren(builder, reach, children, [null, input(ids), input(fog?.mask), input(fog?.streets)]));
    return paint;
  }, [width, height, ox, oy, pixelSize, outlineWidth, edgeThreshold, ink, ratio, ids, fog, time, anchor.x, anchor.y]);

  if (!layer) return <>{children}</>;
  // The canvas is in dp; the layer is saved at the identity, in device pixels, and the world drawn into it in dp.
  return (
    <Group transform={[{ scale: 1 / ratio }]}>
      <Group layer={layer} transform={[{ scale: ratio }]}>
        {children}
      </Group>
    </Group>
  );
}

/** A layer for the filter (the ID layer, or the fog's masks), in dp, as its input in the layer's device pixels. */
function idFilter(ids: SkPicture, width: number, height: number, ratio: number) {
  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width * ratio, height * ratio));
  canvas.scale(ratio, ratio);
  canvas.drawPicture(ids);
  return Skia.ImageFilter.MakePicture(recorder.finishRecordingAsPicture());
}
