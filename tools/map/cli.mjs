// The map tile pipeline (#99): `node tools/map/cli.mjs <tiles|preview|demo>`, run from the project root
// (npm run map:<command>). Paths are relative to the working directory; see design/map/README.md.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { renderAtlas } from "./atlas.mjs";
import { board, drawBoard } from "./preview.mjs";
import { loadMapStyle } from "./style.mjs";
import { loadTiles } from "./tile.mjs";

const root = process.cwd();
const design = path.join(root, "design/map");
const paths = {
  style: path.join(design, "map-style.json"),
  src: path.join(design, "src"),
  out: path.join(design, "out"),
  app: path.join(root, "mobile/assets/map"),
};
const relative = (file) => path.relative(root, file).split(path.sep).join("/");

/** The map style and the tile modules. */
async function load() {
  if (!existsSync(paths.style)) throw new Error(`no ${relative(paths.style)}: the map palette (see design/map/README.md)`);
  const style = loadMapStyle(relative(paths.style));
  return { style, tiles: await loadTiles(paths.src, style.map.seed) };
}

/** Prints each tile's palette problems, which fail the command; true if there are none. */
function report(problems) {
  for (const [id, found] of problems) console.log(`palette  ${id}: ${found.join("; ")}`);
  return problems.size === 0;
}

/** The style, the tiles and their atlas; prints each tile's palette problems, which fail the command. */
async function atlas() {
  const { style, tiles } = await load();
  const rendered = await renderAtlas(tiles, style);
  return { style, tiles, rendered, ok: report(rendered.problems) };
}

function write(file, bytes, dir = paths.out) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, file), bytes);
  console.log(`wrote ${relative(path.join(dir, file))}`);
}

/** Writes the atlas, tiles.png and tiles.json (and with a smooth map, its object IDs, tiles-ids.png), and says what is in it. */
function writeAtlas({ tiles, rendered }) {
  write("tiles.png", rendered.png);
  if (rendered.ids) write("tiles-ids.png", rendered.ids.png);
  write("tiles.json", `${JSON.stringify(rendered.json, null, 2)}\n`);
  const variants = tiles.reduce((sum, tile) => sum + tile.meta.variants, 0);
  console.log(`${tiles.length} tile type(s), ${variants} variant(s), ${Object.keys(rendered.json.edges).length} edge styles × 6 sides`);
}

const COMMANDS = {
  /** design/map/out/tiles.png and tiles.json: every tile type and variant, and every edge piece. */
  async tiles() {
    const built = await atlas();
    writeAtlas(built);
    return built.ok;
  },
  /** The atlas, plus design/map/out/preview.png and preview.json: a 7×7 sample board of mixed terrain, for art review. */
  async preview() {
    const built = await atlas();
    writeAtlas(built);
    const { style, tiles, rendered, ok } = built;
    const layout = board(tiles, style.map.seed);
    write("preview.png", drawBoard(layout, rendered, style.map.render.background));
    write("preview.json", `${JSON.stringify(layout, null, 2)}\n`);
    return ok;
  },
  /**
   * mobile/assets/map/: the atlas with the map's overlays and a piece for each town hex (tiles.png and tiles.json), the
   * demo area's board laid out
   * from its real H3 cells (demo-board.json), and that board fully revealed with the Diamond glowing (demo-board.png),
   * for review. The board logic is the app's, in TypeScript, so this command needs Node's type stripping.
   */
  async demo() {
    const { demoPack } = await import("./demo.mjs");
    const { board, files, problems } = await demoPack(await load(), root);
    for (const [file, bytes] of Object.entries(files)) write(file, bytes, paths.app);
    console.log(`${board.hexes.length} hexes on a ${board.size.join(" × ")} px board`);
    return report(problems);
  },
};

const [command] = process.argv.slice(2);
if (!Object.hasOwn(COMMANDS, command ?? "")) {
  console.error("usage: node tools/map/cli.mjs <tiles|preview|demo>");
  process.exit(2);
}
try {
  process.exitCode = (await COMMANDS[command]()) ? 0 : 1;
} catch (error) {
  console.error(`map:${command}: ${error.message}`);
  process.exitCode = 1;
}
