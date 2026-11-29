// The preview board (#99): a small seeded board of mixed terrain, laid out from the atlas the way the app will.
import { encodePng, hexBytes } from "../creatures/png.mjs";
import { hashString, seededRandom } from "../creatures/seed.mjs";
import { SHORE, bankStyle } from "./edges.mjs";
import { SIDES, WATER } from "./hex.mjs";

const SIZE = 7;
const LAKE = { q: 2, r: 4 };
const PLATEAU = { q: 5, r: 1 };

/** Hex (q, r) in odd-q offset coordinates (flat-top, odd columns shifted south) as cube coordinates. */
const cube = ({ q, r }) => {
  const z = r - (q - (q & 1)) / 2;
  return [q, -q - z, z];
};
const distance = (a, b) => {
  const [ca, cb] = [cube(a), cube(b)];
  return Math.max(...ca.map((v, i) => Math.abs(v - cb[i])));
};
const key = ({ q, r }) => `${q},${r}`;

/** The neighbour of (q, r) across side `k` (an index into SIDES). */
function neighbour({ q, r }, k) {
  const odd = q & 1;
  const [dq, dr] = [[0, -1], [1, odd - 1], [1, odd], [0, 1], [-1, odd], [-1, odd - 1]][k];
  return { q: q + dq, r: r + dr };
}

/**
 * The board: 7 × 7 hexes with a seeded mix of the land tiles, a lake of `water` (if there is a water tile) and a
 * raised plateau. Land is a step above water and the plateau a step above that. Each hex records its tile, variant
 * and height. Each edge records its hex (its tile, variant and height), the side, the piece's style and its name
 * (`<style>-<side>`):
 * - a height edge (the tile's `meta.edge`) where land drops to lower land;
 * - a natural shore where land meets water: the land's bank (`bank-<tile>-<variant>`) sloping down to it, and on the
 *   water a shoreline (`shore`). Water never gets a cliff or log edge.
 */
export function board(tiles, seed) {
  const random = seededRandom(hashString(`${seed}:preview`));
  const water = tiles.find((tile) => tile.meta.id === WATER);
  const land = tiles.filter((tile) => tile !== water);
  const edgeOf = new Map(tiles.map((tile) => [tile.meta.id, tile.meta.edge]));
  const hexes = [];
  for (let q = 0; q < SIZE; q++) {
    for (let r = 0; r < SIZE; r++) {
      const wet = water && distance({ q, r }, LAKE) <= 1;
      const tile = wet || !land.length ? water : land[Math.floor(random() * land.length)];
      const height = wet ? 0 : distance({ q, r }, PLATEAU) <= 1 ? 2 : 1;
      hexes.push({ q, r, tile: tile.meta.id, variant: Math.floor(random() * tile.meta.variants), height });
    }
  }
  const at = new Map(hexes.map((hex) => [key(hex), hex]));
  const edges = [];
  for (const hex of hexes) {
    SIDES.forEach((side, k) => {
      const next = at.get(key(neighbour(hex, k)));
      if (!next) return;
      const [wet, shore] = [hex.tile === WATER, next.tile === WATER];
      const style = wet ? (shore ? null : SHORE) : shore ? bankStyle(hex.tile, hex.variant) : next.height < hex.height ? edgeOf.get(hex.tile) : null;
      if (style) edges.push({ q: hex.q, r: hex.r, tile: hex.tile, variant: hex.variant, height: hex.height, side, style, piece: `${style}-${side}` });
    });
  }
  return { hexes, edges };
}

/**
 * The board drawn from the atlas (`json` and `frames` from renderAtlas) on `background`, in two passes so props can
 * overhang their hex, each back to front (north rows first):
 * 1. every land hex's ground, then its banks; then every water hex's ground, then its shorelines. Water sits a step
 *    below the land, so a lake covers the far edge of the land in front of it, up to where that land's bank turns
 *    away out of sight, and its shallows and foam show whole on every side;
 * 2. every hex's height edges, then its props.
 * Uses only the atlas's own layout: its frame, anchor and board pitches.
 */
export function drawBoard({ hexes, edges }, { json, frames }, background) {
  const [width, height] = json.frame;
  const place = ({ q, r, height: level }) => [
    Math.round(q * json.board.column),
    Math.round((r + (q & 1) / 2) * json.board.row - level * json.board.rise),
  ];
  const spots = hexes.map(place);
  const [minX, minY] = [Math.min(...spots.map(([x]) => x)), Math.min(...spots.map(([, y]) => y))];
  const boardWidth = Math.max(...spots.map(([x]) => x)) - minX + width;
  const boardHeight = Math.max(...spots.map(([, y]) => y)) - minY + height;
  const rgb = new Uint8Array(boardWidth * boardHeight * 3);
  const fill = hexBytes(background);
  for (let i = 0; i < boardWidth * boardHeight; i++) rgb.set(fill, i * 3);
  const stamp = (pixels, [x, y]) => {
    const [ox, oy] = [x - minX, y - minY];
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        const from = (row * width + column) * 4;
        if (pixels[from + 3]) rgb.set(pixels.subarray(from, from + 3), ((oy + row) * boardWidth + ox + column) * 3);
      }
    }
  };
  const order = [...hexes].sort((a, b) => a.r + (a.q & 1) / 2 - (b.r + (b.q & 1) / 2) || a.q - b.q);
  const low = (edge) => edge.style === SHORE || edge.style === bankStyle(edge.tile, edge.variant);
  const edgesOf = (hex, keep) => edges.filter((edge) => edge.q === hex.q && edge.r === hex.r && keep(edge));
  const stampEdge = (edge) => stamp(frames.edges[edge.style][SIDES.indexOf(edge.side)], place(edge));
  const wet = (hex) => hex.tile === WATER;
  for (const hex of [...order.filter((hex) => !wet(hex)), ...order.filter(wet)]) {
    stamp(frames.ground[hex.tile][hex.variant], place(hex));
    edgesOf(hex, low).forEach(stampEdge);
  }
  for (const hex of order) {
    edgesOf(hex, (edge) => !low(edge)).forEach(stampEdge);
    stamp(frames.props[hex.tile][hex.variant], place(hex));
  }
  return encodePng(boardWidth, boardHeight, rgb);
}
