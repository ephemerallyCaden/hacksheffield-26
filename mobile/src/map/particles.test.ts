import { describe, expect, it } from "vitest";
import { createParticles, PARTICLE_BUDGET, stepParticles, type AmbientScene, type Particle } from "./particles";

const VIEW = { x: 0, y: 0, width: 400, height: 300 };
const spots = (n: number) => Array.from({ length: n }, (_, k) => ({ x: 40 + k * 30, y: 60 + (k % 3) * 40 }));
const BUSY: AmbientScene = { view: VIEW, green: spots(6), hints: spots(3), town: spots(4), walker: { x: 200, y: 150, moving: true } };
const DT = 1 / 30;
/** A seeded generator, so a run is the same every time. */
const seeded = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const alive = (pool: Particle[], kind?: Particle["kind"]) => pool.filter((p) => p.alive && (!kind || p.kind === kind)).length;

describe("ambient particles (#386)", () => {
  it("keeps each kind within its budget however long it runs, and fills it when there's room", () => {
    const pool = createParticles();
    const most = { leaf: 0, firefly: 0, puff: 0, dust: 0 };
    const random = seeded(3);
    for (let frame = 0; frame < 60 * 30; frame++) {
      stepParticles(pool, DT, BUSY, random, false);
      for (const kind of Object.keys(most) as Particle["kind"][]) {
        expect(alive(pool, kind), kind).toBeLessThanOrEqual(PARTICLE_BUDGET[kind]);
        most[kind] = Math.max(most[kind], alive(pool, kind));
      }
    }
    expect(most).toEqual(PARTICLE_BUDGET);
  });

  it("lets a particle go once it has lived its lifetime", () => {
    const pool = createParticles();
    const random = seeded(5);
    for (let frame = 0; frame < 300 && !alive(pool, "dust"); frame++) stepParticles(pool, DT, BUSY, random, false);
    const dust = pool.find((p) => p.alive && p.kind === "dust")!;
    expect(dust.life).toBeGreaterThan(0);
    const still: AmbientScene = { ...BUSY, green: [], hints: [], town: [], walker: { x: 200, y: 150, moving: false } };
    for (let t = 0; t <= dust.life + 0.1; t += DT) stepParticles(pool, DT, still, random, false);
    expect(dust.alive).toBe(false);
  });

  it("starts each kind only at its sources in view: no leaves without green on screen, no dust unless walking", () => {
    const pool = createParticles();
    const random = seeded(7);
    const away: AmbientScene = { view: VIEW, green: [{ x: 900, y: 900 }], hints: [], town: [], walker: { x: 200, y: 150, moving: false } };
    for (let frame = 0; frame < 30 * 20; frame++) stepParticles(pool, DT, away, random, false);
    expect(alive(pool)).toBe(0);
  });

  it("is still under reduce motion: nothing starts, and what was moving goes", () => {
    const pool = createParticles();
    const random = seeded(11);
    for (let frame = 0; frame < 30 * 10; frame++) stepParticles(pool, DT, BUSY, random, false);
    expect(alive(pool)).toBeGreaterThan(0);
    stepParticles(pool, DT, BUSY, random, true);
    expect(alive(pool)).toBe(0);
    for (let frame = 0; frame < 30 * 5; frame++) stepParticles(pool, DT, BUSY, random, true);
    expect(alive(pool)).toBe(0);
  });

  it("reuses one pool of particles, allocating none as it runs", () => {
    const pool = createParticles();
    const before = [...pool];
    expect(pool).toHaveLength(Object.values(PARTICLE_BUDGET).reduce((a, b) => a + b, 0));
    const random = seeded(13);
    for (let frame = 0; frame < 30 * 30; frame++) stepParticles(pool, DT, BUSY, random, false);
    expect(pool).toHaveLength(before.length);
    pool.forEach((particle, i) => expect(particle).toBe(before[i]));
  });
});
