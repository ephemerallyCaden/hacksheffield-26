// The world layer's post-process preview (#241): `npm run post:preview -- <in.png> <out.png> [--pixel N]
// [--outline N] [--threshold N] [--ink #rrggbb] [--ids ids.png]`, run from the project root. It runs the app's SkSL
// (mobile/src/render/shader.ts) through CanvasKit, the web build of the Skia the app draws with, so a PNG comes out as
// the map would show it. `--pixel` is the art pixel in the image's pixels (default 1); the rest default to the app's
// (mobile/src/render/post.ts), and the ink to the map's (design/map/map-style.json). `--ids` is the ID layer, the
// same size: each object in one flat colour, its ID (post.ts → `idColour`), the ground 0 or see-through. `--fog` and
// `--streets` turn on the fog of war (#312), both the same size too: the fog's coverage before its dither, and the
// streets', as alpha. `--time` is how long the fog has been moving, in seconds (#386).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseArgs } from "node:util";
import CanvasKitInit from "canvaskit-wasm";
import { FOG_DEFAULTS, POST_DEFAULTS, postUniforms } from "../../mobile/src/render/post.ts";
import { PIXEL_INK } from "../../mobile/src/render/shader.ts";

const USAGE =
  "usage: npm run post:preview -- <in.png> <out.png> [--pixel N] [--outline N] [--threshold N] [--ink #rrggbb] [--ids ids.png] [--fog fog.png --streets streets.png [--time s]]";
const require = createRequire(import.meta.url);

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** The command line's parameters, each checked. */
function parameters() {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        pixel: { type: "string" },
        outline: { type: "string" },
        threshold: { type: "string" },
        ink: { type: "string" },
        ids: { type: "string" },
        fog: { type: "string" },
        streets: { type: "string" },
        time: { type: "string" },
      },
    });
  } catch (error) {
    fail(`${error.message}\n${USAGE}`);
  }
  const { positionals, values } = parsed;
  if (positionals.length !== 2 || (values.fog === undefined) !== (values.streets === undefined)) fail(USAGE);
  const number = (name, fallback, valid) => {
    const value = values[name] === undefined ? fallback : Number(values[name]);
    if (!Number.isFinite(value) || !valid(value)) fail(`--${name} ${values[name]} is out of range\n${USAGE}`);
    return value;
  };
  const style = JSON.parse(readFileSync(new URL("../../design/map/map-style.json", import.meta.url), "utf8"));
  return {
    input: path.resolve(positionals[0]),
    output: path.resolve(positionals[1]),
    ids: values.ids === undefined ? null : path.resolve(values.ids),
    fog: values.fog === undefined ? null : [path.resolve(values.fog), path.resolve(values.streets)],
    time: number("time", 0, (n) => n >= 0),
    params: {
      pixelSize: number("pixel", 1, (n) => Number.isInteger(n) && n >= 1),
      outlineWidth: number("outline", POST_DEFAULTS.outlineWidth, (n) => n >= 0 && n <= 2),
      edgeThreshold: number("threshold", POST_DEFAULTS.edgeThreshold, (n) => n >= 0),
      ink: values.ink ?? style.ink,
    },
  };
}

/** `png` (with its ID layer `idsPng`, and its fog and street masks `fogPngs`, if any) through the post-process, as a PNG. */
async function postProcess(png, idsPng, fogPngs, params, time = 0) {
  const CanvasKit = await CanvasKitInit({ locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`) });
  const decode = (bytes, name) => {
    const decoded = CanvasKit.MakeImageFromEncoded(bytes);
    if (!decoded) throw new Error(`${name} isn't an image CanvasKit can read`);
    return decoded;
  };
  const image = decode(png, "the image");
  const ids = idsPng && decode(idsPng, "the ID layer");
  const [fog, streets] = fogPngs ? [decode(fogPngs[0], "the fog mask"), decode(fogPngs[1], "the street mask")] : [null, null];
  const [width, height] = [image.width(), image.height()];
  for (const [layer, name] of [[ids, "ID layer"], [fog, "fog mask"], [streets, "street mask"]]) {
    if (layer && (layer.width() !== width || layer.height() !== height)) {
      throw new Error(`the ${name} is ${layer.width()} × ${layer.height()}, the image ${width} × ${height}`);
    }
  }
  let problem = "";
  const effect = CanvasKit.RuntimeEffect.Make(PIXEL_INK, (error) => (problem = error));
  if (!effect) throw new Error(`the post-process SkSL doesn't compile: ${problem}`);

  const uniforms = postUniforms({ width, height }, [0, 0], params, 1, Boolean(ids), fog ? { ...FOG_DEFAULTS, time } : null);
  const floats = new Float32Array(effect.getUniformFloatCount());
  for (let i = 0; i < effect.getUniformCount(); i++) {
    const name = effect.getUniformName(i);
    if (!uniforms[name]) throw new Error(`postUniforms gives no value for the shader's uniform ${name}`);
    floats.set(uniforms[name], effect.getUniform(i).slot);
  }
  const { Clamp } = CanvasKit.TileMode;
  const shader = (layer) => layer.makeShaderOptions(Clamp, Clamp, CanvasKit.FilterMode.Nearest, CanvasKit.MipmapMode.None);
  const paint = new CanvasKit.Paint();
  const linear = (layer) => layer.makeShaderOptions(Clamp, Clamp, CanvasKit.FilterMode.Linear, CanvasKit.MipmapMode.None);
  paint.setShader(effect.makeShaderWithChildren(floats, [shader(image), shader(ids ?? image), shader(fog ?? image), streets ? linear(streets) : shader(image)]));
  paint.setBlendMode(CanvasKit.BlendMode.Src);
  const surface = CanvasKit.MakeSurface(width, height);
  surface.getCanvas().drawRect(CanvasKit.LTRBRect(0, 0, width, height), paint);
  return surface.makeImageSnapshot().encodeToBytes();
}

const { input, output, ids, fog, time, params } = parameters();
let png;
try {
  png = await postProcess(readFileSync(input), ids ? readFileSync(ids) : null, fog && fog.map((file) => readFileSync(file)), params, time);
} catch (error) {
  fail(`${path.relative(process.cwd(), input)}: ${error.message}`);
}
mkdirSync(path.dirname(output), { recursive: true });
writeFileSync(output, png);
console.log(`wrote ${path.relative(process.cwd(), output)}`);
