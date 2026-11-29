// The world layer's post-process (#241), in SkSL: the app runs it as a Skia image filter over the world layer
// (PixelInk.tsx), and tools/post/preview.mjs runs it through CanvasKit over a PNG. No imports: the preview loads this
// module through Node's type stripping.

/**
 * One pass over the smooth world layer. It pixelates it to the art-pixel grid, each block taking the colour at its
 * centre (opaque, or see-through where it's less than half covered), then inks a block on the front side of an edge,
 * `outlineWidth` art pixels wide (at most 2):
 * - With an ID layer (`useIds` 1): `ids` is the same world with each object in one flat colour, its ID as 24-bit RGB
 *   (post.ts → `idColour`), the ground 0. A block is inked where a block within reach has a smaller ID: the ground or
 *   an object behind it, since objects are numbered in draw order. Colour inside one ID is never inked.
 * - Without one, it falls back to the colours: an opaque block next to a see-through one (a silhouette), or next to a
 *   block more than `edgeThreshold` away in RGB if it's the darker of the two. An antialiased edge can leave a block
 *   of in-between colour, so it also looks across one such block, two blocks on.
 *
 * Everything is in the layer's pixels, sampled at pixel centres, so nearest and linear sampling read the same.
 * `origin` is a corner of the grid and `size` the layer's size: blocks past its edge read its edge pixels, so the
 * screen's edge is never inked.
 *
 * With the fog of war (`useFog` 1, #312), a fogged block is plain `paper` with the real streets (`streets`, their
 * coverage as alpha) in `street` at up to `streetStrength`, and never inked. `fog` is how much the fog covers, before
 * the dither: a block is fogged where it and the develop dither (noise 0.9 × n − 0.45, design/motion.md) reach a half,
 * the edge breathing a little with `time` (seconds, #386), and the paper drifts in slow, faint patches. The noise is by
 * the block's place on the board (`boardCell` is the board's origin, in blocks), so it holds still as the map pans.
 */
export const PIXEL_INK = `
uniform shader world;
uniform shader ids;
uniform shader fog;
uniform shader streets;
uniform float2 size;
uniform float2 origin;
uniform float pixelSize;
uniform float outlineWidth;
uniform float edgeThreshold;
uniform float useIds;
uniform half4 ink;
uniform float useFog;
uniform half4 paper;
uniform half4 street;
uniform float streetStrength;
uniform float time;
uniform float2 boardCell;

const int REACH = 2;
const half3 LUMA = half3(0.299, 0.587, 0.114);

float hash(float2 p) {
  return fract(sin(dot(p, float2(12.9898, 78.233))) * 43758.5453);
}

float smoothNoise(float2 p) {
  float2 i = floor(p);
  float2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1, 0)), f.x), mix(hash(i + float2(0, 1)), hash(i + float2(1, 1)), f.x), f.y);
}

float2 centreOf(float2 cell) {
  return clamp(floor(origin + (cell + 0.5) * pixelSize) + 0.5, float2(0.5), size - 0.5);
}

half4 colourAt(float2 cell) {
  half4 colour = world.eval(centreOf(cell));
  return colour.a < 0.5 ? half4(0) : half4(colour.rgb / colour.a, 1);
}

float idAt(float2 cell) {
  half4 colour = ids.eval(centreOf(cell));
  if (colour.a < 0.5) return 0.0;
  float3 bytes = floor(float3(colour.rgb / colour.a) * 255.0 + 0.5);
  return dot(bytes, float3(65536.0, 256.0, 1.0));
}

bool darker(half3 here, half3 there, float2 step) {
  half a = dot(here, LUMA);
  half b = dot(there, LUMA);
  return a < b || (a == b && (step.y > 0.0 || (step.y == 0.0 && step.x > 0.0)));
}

half4 main(float2 coord) {
  float2 cell = floor((coord - origin) / pixelSize);
  if (useFog > 0.5) {
    float2 centre = centreOf(cell);
    float2 place = cell - boardCell;
    float breathe = 0.04 * sin(time * 0.7 + (place.x - place.y) * 0.11);
    if (fog.eval(centre).a + 0.9 * hash(place) - 0.45 + breathe >= 0.5) {
      float drift = smoothNoise(place / 28.0 + float2(time * 0.03, time * 0.012));
      half4 sheet = half4(paper.rgb * (1.0 - 0.04 * drift), 1.0);
      return mix(sheet, street, clamp(streets.eval(centre).a * 1.4, 0.0, 1.0) * streetStrength);
    }
  }
  half4 here = colourAt(cell);
  if (here.a == 0.0) return here;
  float id = useIds > 0.5 ? idAt(cell) : 0.0;
  for (int y = -REACH; y <= REACH; y++) {
    for (int x = -REACH; x <= REACH; x++) {
      float2 step = float2(float(x), float(y));
      float reach = length(step);
      if (reach == 0.0 || reach > outlineWidth) continue;
      if (useIds > 0.5) {
        if (idAt(cell + step) < id) return ink;
        continue;
      }
      half4 there = colourAt(cell + step);
      if (there.a == 0.0) return ink;
      half near = distance(here.rgb, there.rgb);
      if (near > edgeThreshold) {
        if (darker(here.rgb, there.rgb, step)) return ink;
      } else if (reach == 1.0 && near > 0.0) {
        half4 far = colourAt(cell + 2.0 * step);
        half across = distance(here.rgb, far.rgb);
        half beyond = distance(there.rgb, far.rgb);
        bool between = beyond <= edgeThreshold && near + beyond <= 1.25 * across;
        if (far.a > 0.0 && across > edgeThreshold && between && darker(here.rgb, far.rgb, step)) return ink;
      }
    }
  }
  return here;
}
`;
