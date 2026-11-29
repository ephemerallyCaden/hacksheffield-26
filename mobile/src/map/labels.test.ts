import { describe, expect, test } from "vitest";
import { clearOfPlayer } from "./labels";

const player = { left: 180, top: 300, right: 220, bottom: 360 };

describe("a district label gets out of the adventurer's way (#236)", () => {
  test("a label over the adventurer moves up until its bottom is above the adventurer's head", () => {
    const label = { left: 100, top: 310, right: 300, bottom: 354 };
    const dy = clearOfPlayer(label, player, 4);
    expect(label.bottom + dy).toBe(player.top - 4);
    expect(dy).toBeLessThan(0);
  });

  test("a label clear of the adventurer stays where it is", () => {
    expect(clearOfPlayer({ left: 400, top: 310, right: 600, bottom: 354 }, player, 4)).toBe(0);
    expect(clearOfPlayer({ left: 100, top: 200, right: 300, bottom: 290 }, player, 4)).toBe(0);
  });
});
