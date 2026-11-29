import { describe, expect, it } from "vitest";
import sheetJson from "../../assets/sprites/player-sprites.json";
import type { Rect } from "./board";
import { facing, pose, type Direction, type PlayerSheet } from "./player";

const DIRECTIONS: Direction[] = ["s", "sw", "w", "nw", "n", "ne", "e", "se"];
/** A sheet like player-sprites.json: one row of frames per clip and direction. */
function sheet(): PlayerSheet {
  const row = (clip: number, direction: number, count: number): Rect[] =>
    Array.from({ length: count }, (_, frame) => ({ x: frame * 128, y: (clip * 8 + direction) * 128, w: 128, h: 128 }));
  return {
    size: [128, 128],
    directions: DIRECTIONS,
    clips: {
      run: { fps: 20, loop: true, anchor: [64, 102], frames: DIRECTIONS.map((_, d) => row(0, d, 12)) },
      idle: { fps: 12, loop: true, anchor: [64, 103], frames: DIRECTIONS.map((_, d) => row(1, d, 24)) },
    },
  };
}

describe("the adventurer on the map (#16)", () => {
  it("faces the way it moves on screen, in 8 directions, and keeps facing that way when it stops", () => {
    const moves: [number, number, Direction][] = [
      [0, 10, "s"], [-7, 7, "sw"], [-10, 0, "w"], [-7, -7, "nw"],
      [0, -10, "n"], [7, -7, "ne"], [10, 0, "e"], [7, 7, "se"],
      [10, 3, "e"], [3, 10, "s"],
    ];
    for (const [dx, dy, want] of moves) expect(facing(dx, dy, "n"), `(${dx}, ${dy})`).toBe(want);
    expect(facing(0, 0, "w")).toBe("w");
  });

  it("runs while it walks and idles while it stands, at each clip's frame rate, in the frames for its direction", () => {
    const frames = sheet();
    const e = DIRECTIONS.indexOf("e");
    expect(pose(frames, { moving: true, direction: "e", elapsedMs: 120 })).toEqual({ rect: frames.clips.run.frames[e][2], anchor: [64, 102] });
    expect(pose(frames, { moving: true, direction: "e", elapsedMs: 650 })).toEqual({ rect: frames.clips.run.frames[e][1], anchor: [64, 102] });
    expect(pose(frames, { moving: false, direction: "e", elapsedMs: 1000 })).toEqual({ rect: frames.clips.idle.frames[e][12], anchor: [64, 103] });
  });
});

describe(`the adventurer always has a frame (#319)`, () => {
  const shipped = sheetJson as PlayerSheet;
  it("has its clip's first frame when asked for one up to a frame before the clip starts", () => {
    for (const moving of [true, false]) {
      const clip = shipped.clips[moving ? "run" : "idle"];
      for (const direction of DIRECTIONS) {
        for (const elapsedMs of [-1, -16, -51]) {
          expect(pose(shipped, { moving, direction, elapsedMs }).rect, `${moving ? "run" : "idle"} ${direction} at ${elapsedMs}ms`).toEqual(
            clip.frames[shipped.directions.indexOf(direction)][0],
          );
        }
      }
    }
  });
});
