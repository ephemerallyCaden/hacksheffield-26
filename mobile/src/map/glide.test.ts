import { describe, expect, it } from "vitest";
import sheetJson from "../../assets/sprites/player-sprites.json";
import { glidePose, type Glide } from "./glide";
import type { PlayerSheet } from "./player";

const sheet = sheetJson as PlayerSheet;
const glide: Glide = { from: { lat: 53.38, lng: -1.48 }, to: { lat: 53.381, lng: -1.479 }, start: 10_000, ms: 2000, direction: "e" };

describe("the adventurer has a frame on every render of the map (#319)", () => {
  it("a render whose clock is older than a glide that has just started poses the adventurer at the glide's start, with a frame", () => {
    const early = glidePose(sheet, glide, glide.start - 4);
    const atStart = glidePose(sheet, glide, glide.start);
    expect(early.position).toEqual(glide.from);
    expect(early.frame.rect).toEqual(atStart.frame.rect);
    expect(early.frame.rect).toBeDefined();
  });
});
