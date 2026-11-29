import { gridDisk, gridRingUnsafe } from "h3-js";
import { describe, expect, it } from "vitest";
import { hintBubbles } from "./hint-bubbles";

const PLAYER = "8919420c91bffff";
const ring1 = gridDisk(PLAYER, 1).filter((cell) => cell !== PLAYER);
const far = gridRingUnsafe(PLAYER, 4);

describe("hint bubbles (#344)", () => {
  it("shows one bubble per connected group of hint hexes, on the group's hex nearest the player", () => {
    const outer = gridDisk(ring1[0]!, 1).find((cell) => !gridDisk(PLAYER, 1).includes(cell))!;
    const adjacent = hintBubbles([outer, ring1[0]!], PLAYER);
    expect(adjacent).toHaveLength(1);
    expect(adjacent[0]!.cell).toBe(ring1[0]);

    const separate = hintBubbles([ring1[0]!, far[0]!], PLAYER);
    expect(separate.map(({ cell }) => cell).sort()).toEqual([ring1[0]!, far[0]!].sort());

    const withPlayer = hintBubbles([ring1[1]!, PLAYER, ring1[2]!], PLAYER);
    expect(withPlayer).toEqual([{ id: expect.any(String), cell: PLAYER }]);
  });

  it("keeps a group's id as the player moves, so its bubble doesn't show again", () => {
    const group = [ring1[0]!, ring1[1]!];
    expect(hintBubbles(group, PLAYER)[0]!.id).toBe(hintBubbles(group, far[0]!)[0]!.id);
  });
});
