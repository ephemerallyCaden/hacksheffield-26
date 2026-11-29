// The map's ambient particles (#386): a few leaves, fireflies, chimney puffs and footstep dust drifting over the
// world layer, from one fixed pool, so nothing is allocated as they run.

export type ParticleKind = "leaf" | "firefly" | "puff" | "dust";

/** One particle of the pool: where it is (board px), how it moves (px a second), how old it is and how long it lives (seconds). */
export type Particle = { kind: ParticleKind; alive: boolean; x: number; y: number; vx: number; vy: number; age: number; life: number; seed: number };

/** How many of each kind may be alive at once. */
export const PARTICLE_BUDGET: Readonly<Record<ParticleKind, number>> = { leaf: 4, firefly: 3, puff: 2, dust: 3 };

/** What the particles start from, in board px: the view on screen, the revealed green and town hexes and the hint hexes, and the player. */
export type AmbientScene = {
  view: { x: number; y: number; width: number; height: number };
  green: readonly { x: number; y: number }[];
  hints: readonly { x: number; y: number }[];
  town: readonly { x: number; y: number }[];
  walker: { x: number; y: number; moving: boolean } | null;
};

/** The pool, every particle not yet alive. */
export function createParticles(): Particle[] {
  throw new Error("not implemented: createParticles");
}

/** The pool `dt` seconds on: each alive particle moves and ages, and new ones start at their sources, within budget; under `still`, none. */
export function stepParticles(pool: Particle[], dt: number, scene: AmbientScene, random: () => number, still: boolean): void {
  throw new Error(`not implemented: stepParticles over ${pool.length} for ${dt} s, ${scene.green.length} green, ${random()}, ${still}`);
}
