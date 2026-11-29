import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const kit = readFileSync(new URL("../../design/ui/kit/icons.js", import.meta.url), "utf8");
const masks = new URL("../../mobile/assets/ui/icons/", import.meta.url);

/** The `d` of each path in kit icon `name` (design/ui/kit/icons.js). */
function iconPaths(name: string): string[] {
  const markup = kit.match(new RegExp(`\\n\\s*${name}: '([^']*)'`))?.[1] ?? "";
  return [...markup.matchAll(/<path d="([^"]+)"\/>/g)].map(([, d]) => d!);
}

/** The corners of a path drawn with straight lines (M, L, l), in order, up to its close. */
function corners(d: string): [number, number][] {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g) ?? [];
  const points: [number, number][] = [];
  let command = "";
  let at: [number, number] = [0, 0];
  for (let i = 0; i < tokens.length; ) {
    const token = tokens[i]!;
    if (/[a-zA-Z]/.test(token)) {
      command = token;
      i += 1;
      if (/z/i.test(command)) break;
      continue;
    }
    const [x, y] = [Number(token), Number(tokens[i + 1])];
    i += 2;
    at = command === command.toLowerCase() ? [at[0] + x, at[1] + y] : [x, y];
    points.push(at);
  }
  return points;
}

/** A PNG's width and height, from its IHDR chunk. */
function pngSize(name: string): number[] {
  const bytes = readFileSync(new URL(name, masks));
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

it("draws the Waypoints icon as an 8-pointed star, one outline round the icon's centre, with its masks at 1×, 2× and 3×", () => {
  const paths = iconPaths("waypoints");
  expect(paths).toHaveLength(1);
  const outline = corners(paths[0] ?? "");
  expect(outline).toHaveLength(16);

  // Its corners alternate between 8 points and the 8 notches between them, the points 45° apart.
  const around = outline.map(([x, y]) => ({ r: Math.hypot(x - 12, y - 12), degrees: (Math.atan2(y - 12, x - 12) * 180) / Math.PI }));
  const points = around.filter((_, i) => i % 2 === 0);
  const notches = around.filter((_, i) => i % 2 === 1);
  expect(Math.min(...points.map(({ r }) => r))).toBeGreaterThan(Math.max(...notches.map(({ r }) => r)) + 2);
  const turns = points.map(({ degrees }, i) => (degrees - points[0]!.degrees - i * 45 + 720) % 360);
  expect(turns.every((turn) => turn < 3 || turn > 357)).toBe(true);

  expect(["waypoints.png", "waypoints@2x.png", "waypoints@3x.png"].map(pngSize)).toEqual([
    [24, 24],
    [48, 48],
    [72, 72],
  ]);
});
