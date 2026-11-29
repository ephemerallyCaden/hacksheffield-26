import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLocalClips, type Clip, type Clock } from "./clips";

afterEach(() => {
  vi.restoreAllMocks();
});

/** A clock whose time moves only when the test moves it, running each timer as it comes due. */
function fakeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const clock: Clock = {
    now: () => now,
    setTimeout: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout: (handle) => {
      timers.delete(handle as number);
    },
  };
  function advance(ms: number) {
    const end = now + ms;
    for (;;) {
      const due = [...timers].filter(([, t]) => t.at <= end).sort(([, a], [, b]) => a.at - b.at)[0];
      if (!due) break;
      timers.delete(due[0]);
      now = due[1].at;
      due[1].fn();
    }
    now = end;
  }
  return { clock, advance };
}

/** A Local in AR, with each clip it asks Viro for and when. */
function arLocal(localId: string, clock: Clock, random: () => number) {
  const played: { clip: Clip | null; at: number }[] = [];
  const clips = createLocalClips({ localId, clock, random, play: (clip) => played.push({ clip, at: clock.now() }) });
  return { clips, played };
}

describe("AR creatures play their happy animation at random (#496)", () => {
  it("while idle in AR, each creature plays its GLB's happy clip at random 4–10 s intervals, independently, then returns to idle, and never over popout", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const { clock, advance } = fakeClock();
    // One random source for both, as Math.random is: each draw is one Local's next wait.
    const draws = [0, 0.75, 0.5, 0.25];
    const random = () => draws.shift() ?? 0.5;
    const cone = arLocal("traffic-cone", clock, random);
    const cat = arLocal("cat", clock, random);

    // Nothing plays over the pop-outs, however long they take to land.
    advance(5_000);
    expect([...cone.played, ...cat.played]).toEqual([]);

    // Both land at 5 s: each idles, then waits its own time for happy (4 s and 8.5 s).
    cone.clips.landed(true);
    cat.clips.landed(true);
    advance(3_999);
    expect(cone.played).toEqual([{ clip: "idle", at: 5_000 }]);
    advance(1);
    expect(cone.played.at(-1)).toEqual({ clip: "happy", at: 9_000 });
    expect(cat.played).toEqual([{ clip: "idle", at: 5_000 }]);

    // Viro reports the idle that happy cut short as happy starts: the happy plays on.
    advance(16);
    cone.clips.finished();
    expect(cone.played.at(-1)?.clip).toBe("happy");

    // The cone's happy ends 0.77 s in: back to idle, with a fresh wait (7 s).
    advance(754);
    cone.clips.finished();
    advance(9_000);
    expect(cone.played).toEqual([
      { clip: "idle", at: 5_000 },
      { clip: "happy", at: 9_000 },
      { clip: "idle", at: 9_770 },
      { clip: "happy", at: 16_770 },
    ]);
    // The cat's came at 13.5 s. Viro never reported its end, so it went back to idle 3 s later.
    expect(cat.played).toEqual([
      { clip: "idle", at: 5_000 },
      { clip: "happy", at: 13_500 },
      { clip: "idle", at: 16_500 },
    ]);
  });

  it("a creature whose GLB has no happy clip just keeps idling, and logs that once (C2)", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const { clock, advance } = fakeClock();
    const piano = arLocal("street-piano", clock, () => 0);

    piano.clips.landed(false);
    advance(60_000);

    expect(piano.played, "nothing is asked of Viro, so its bob carries on").toEqual([]);
    const lines = log.mock.calls.map(([line]) => String(line)).filter((line) => line.includes("street-piano"));
    expect(lines).toEqual([expect.stringContaining("no happy clip")]);
  });

  it("with reduce motion, plays no random happy (nor the idle loop, as every loop stops: design/motion.md → Reduced motion)", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const { clock, advance } = fakeClock();
    const cone = arLocal("traffic-cone", clock, () => 0);

    cone.clips.setReduceMotion(true);
    cone.clips.landed(true);
    advance(60_000);
    expect(cone.played).toEqual([]);

    // Turned off, it idles and plays happy again. Turned on during that happy, the happy finishes and nothing follows.
    cone.clips.setReduceMotion(false);
    advance(4_000);
    cone.clips.setReduceMotion(true);
    advance(800);
    cone.clips.finished();
    advance(60_000);
    expect(cone.played).toEqual([
      { clip: "idle", at: 60_000 },
      { clip: "happy", at: 64_000 },
      { clip: null, at: 64_800 },
    ]);
  });
});

describe("every AR creature (#496)", () => {
  it("faces the camera and plays its clips wherever it's mounted: PopoutNode mounts every Viro3DObject in mobile/src, and wires both", () => {
    const srcDir = fileURLToPath(new URL("..", import.meta.url));
    // The code alone: a doc comment that names `<Viro3DObject />` (models.ts has one) mounts nothing.
    const code = (file: string) => readFileSync(path.join(srcDir, file), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    const mounts = readdirSync(srcDir, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .filter((file) => code(file).includes("<Viro3DObject"));
    expect(mounts).toEqual([path.join("ar", "PopoutNode.tsx")]);

    const popout = code(path.join("ar", "PopoutNode.tsx"));
    expect(popout, "it turns to face the camera").toContain("createFacing(");
    expect(popout, "it plays idle and happy").toContain("createLocalClips(");
  });
});
