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

type Spot = { x: number; y: number };

/**
 * How each kind starts and moves: how many start a second (while it has room and a source on screen), how far from
 * its source (±x, ±y board px), its speed (px a second, as [least, more] on each axis) and its lifetime (seconds).
 */
const KINDS: Readonly<Record<ParticleKind, { rate: number; spread: [number, number]; vx: [number, number]; vy: [number, number]; life: [number, number] }>> = {
  // Leaves and petals drift down the wind over green hexes.
  leaf: { rate: 1, spread: [40, 25], vx: [5, 6], vy: [4, 4], life: [4, 2] },
  // Fireflies wander slowly over a hint.
  firefly: { rate: 1.5, spread: [35, 20], vx: [-4, 8], vy: [-3, 6], life: [2.5, 1] },
  // A chimney puff rises and fades over town.
  puff: { rate: 0.8, spread: [25, 10], vx: [2, 2], vy: [-9, 3], life: [2.5, 1] },
  // Dust kicks up at the player's feet as it walks.
  dust: { rate: 8, spread: [4, 1], vx: [-6, 12], vy: [-3, 1], life: [0.4, 0.2] },
};
const KIND_ORDER = Object.keys(PARTICLE_BUDGET) as ParticleKind[];
// A source just off screen may start a particle that drifts in.
const MARGIN = 20;

/** The pool, every particle not yet alive: PARTICLE_BUDGET slots of each kind. */
export function createParticles(): Particle[] {
  return KIND_ORDER.flatMap((kind) => Array.from({ length: PARTICLE_BUDGET[kind] }, (): Particle => ({ kind, alive: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0, seed: 0 })));
}

/** Where `kind` (but dust) starts from in `scene`. */
const sourcesOf = (scene: AmbientScene, kind: Exclude<ParticleKind, "dust">): readonly Spot[] => (kind === "leaf" ? scene.green : kind === "firefly" ? scene.hints : scene.town);

/** One of `spots` on screen (with MARGIN), picked by `random`, or null if none is. */
function onScreen(spots: readonly Spot[], { view }: AmbientScene, random: () => number): Spot | null {
  const [left, top, right, bottom] = [view.x - MARGIN, view.y - MARGIN, view.x + view.width + MARGIN, view.y + view.height + MARGIN];
  let count = 0;
  for (const s of spots) if (s.x >= left && s.x <= right && s.y >= top && s.y <= bottom) count++;
  if (!count) return null;
  let index = Math.min(count - 1, Math.floor(random() * count));
  for (const s of spots) if (s.x >= left && s.x <= right && s.y >= top && s.y <= bottom && index-- === 0) return s;
  return null;
}

/** The pool `dt` seconds on: each alive particle moves and ages, and new ones start at their sources, within budget; under `still`, none. */
export function stepParticles(pool: Particle[], dt: number, scene: AmbientScene, random: () => number, still: boolean): void {
  if (still) {
    for (const particle of pool) particle.alive = false;
    return;
  }
  for (const particle of pool) {
    if (!particle.alive) continue;
    particle.age += dt;
    if (particle.age >= particle.life) particle.alive = false;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  for (const kind of KIND_ORDER) {
    const { rate, spread, vx, vy, life } = KINDS[kind];
    if (random() >= rate * dt) continue;
    let slot: Particle | null = null;
    for (const particle of pool) if (particle.kind === kind && !particle.alive) slot = particle;
    if (!slot) continue;
    const from = kind === "dust" ? (scene.walker?.moving ? scene.walker : null) : onScreen(sourcesOf(scene, kind), scene, random);
    if (!from) continue;
    slot.alive = true;
    slot.x = from.x + (random() * 2 - 1) * spread[0];
    slot.y = from.y + (random() * 2 - 1) * spread[1];
    slot.vx = vx[0] + random() * vx[1];
    slot.vy = vy[0] + random() * vy[1];
    slot.age = 0;
    slot.life = life[0] + random() * life[1];
    slot.seed = random();
  }
}
