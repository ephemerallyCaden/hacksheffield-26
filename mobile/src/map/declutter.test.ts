import { describe, expect, it } from "vitest";
import { declutter, type Placeable } from "./declutter";

const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height });
const DISTRICT = 2;
const BUBBLE = 1;
const HUD = box(0, 0, 360, 100);
const SHEET = box(0, 560, 360, 220);

const WIDTH = 360;

/** Where each shown label ends up. */
function placed(labels: Placeable[], obstacles = [HUD, SHEET]) {
  const shifts = declutter(labels, obstacles, WIDTH);
  return labels.flatMap(({ id, rect }) => {
    const shift = shifts.get(id);
    if (!shift) return [];
    const { dx, dy } = shift;
    return [{ id, rect: { left: rect.left + dx, right: rect.right + dx, top: rect.top + dy, bottom: rect.bottom + dy } }];
  });
}

const overlap = (a: Placeable["rect"], b: Placeable["rect"]) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

describe("map labels never overlap (#344)", () => {
  it("keeps labels clear of each other, the HUD, chips and sheet; a district label wins over a hint bubble", () => {
    const labels: Placeable[] = [
      { id: "bubble-on-district", priority: BUBBLE, rect: box(120, 310, 110, 30) },
      { id: "district", priority: DISTRICT, rect: box(80, 300, 200, 40) },
      { id: "bubble-under-hud", priority: BUBBLE, rect: box(20, 80, 110, 30) },
      { id: "bubble-on-sheet", priority: BUBBLE, rect: box(200, 570, 110, 30) },
      { id: "bubble-clear", priority: BUBBLE, rect: box(20, 420, 110, 30) },
    ];
    const shown = placed(labels);
    expect(shown.find(({ id }) => id === "district")?.rect).toEqual(labels[1]!.rect);
    expect(shown.find(({ id }) => id === "bubble-clear")?.rect).toEqual(labels[4]!.rect);
    for (const [i, a] of shown.entries()) {
      for (const obstacle of [HUD, SHEET]) expect(overlap(a.rect, obstacle), `${a.id} on the chrome`).toBe(false);
      for (const b of shown.slice(i + 1)) expect(overlap(a.rect, b.rect), `${a.id} on ${b.id}`).toBe(false);
    }
  });

  it("slides a label at the screen's edge inside it, and hides one too wide to fit", () => {
    const shown = placed([
      { id: "off-right", priority: BUBBLE, rect: box(300, 420, 110, 30) },
      { id: "off-left", priority: BUBBLE, rect: box(-40, 470, 110, 30) },
      { id: "too-wide", priority: DISTRICT, rect: box(0, 200, 400, 40) },
    ]);
    expect(shown.map(({ id }) => id).sort()).toEqual(["off-left", "off-right"]);
    for (const { id, rect } of shown) {
      expect(rect.left, id).toBeGreaterThanOrEqual(0);
      expect(rect.right, id).toBeLessThanOrEqual(WIDTH);
    }
  });
});
