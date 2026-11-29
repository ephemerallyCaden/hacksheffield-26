/** What a find paid, to burst out of the Local. */
export type Rewards = { xp: number; waypoints: number };

/** One orb or coin: its share of the reward, when it leaves the Local, starts for the HUD, and lands there (ms). */
export type Flight = { kind: "xp" | "waypoints"; value: number; launch: number; magnet: number; land: number; rate: number };

/** The whole burst: each flight, how long it runs, and how many sounds it plays. */
export type BurstPlan = { flights: Flight[]; totalMs: number; sounds: number; rewards: Rewards };

/** About this much XP an orb, and a Waypoint a coin, at most this many of each. */
const XP_PER_ORB = 10;
const MOST_ORBS = 12;
const MOST_COINS = 8;
/** Each piece leaves the Local this long after the last, scatters for `SCATTER_MS`, then magnets in over `FLIGHT_MS`. */
const LAUNCH_GAP_MS = 25;
const SCATTER_MS = 320;
const FLIGHT_MS = 520;
/** The pieces land this far apart, one after another. */
const LAND_GAP_MS = 90;
/** Each landing plays the collection sound this much faster (and higher) than the last, up to Android's 2×. */
const RATE_STEP = 0.07;
const FASTEST = 2;
/** With reduce motion the HUD counts up over this long instead. */
const COUNT_MS = 600;

/** Splits `total` into at most `cap` shares of about `unit` each, largest first, that sum to exactly `total`. */
export function splitReward(total: number, unit: number, cap: number): number[] {
  if (total <= 0) return [];
  const pieces = Math.min(cap, Math.max(1, Math.round(total / unit)), total);
  const base = Math.floor(total / pieces);
  return Array.from({ length: pieces }, (_, i) => base + (i < total - base * pieces ? 1 : 0));
}

/** The burst for `rewards`: orbs into the XP bar, then coins into Waypoints, landing one after another. */
export function burstPlan(rewards: Rewards, reduceMotion: boolean): BurstPlan {
  if (reduceMotion) return { flights: [], totalMs: COUNT_MS, sounds: 1, rewards };
  const pieces = [
    ...splitReward(rewards.xp, XP_PER_ORB, MOST_ORBS).map((value) => ({ kind: "xp" as const, value })),
    ...splitReward(rewards.waypoints, 1, MOST_COINS).map((value) => ({ kind: "waypoints" as const, value })),
  ];
  let sameKind = 0;
  const flights = pieces.map(({ kind, value }, i) => {
    sameKind = i > 0 && pieces[i - 1]!.kind === kind ? sameKind + 1 : 0;
    const launch = i * LAUNCH_GAP_MS;
    const magnet = SCATTER_MS + i * LAND_GAP_MS;
    return { kind, value, launch, magnet, land: magnet + FLIGHT_MS, rate: Math.min(FASTEST, 1 + sameKind * RATE_STEP) };
  });
  const totalMs = flights.length > 0 ? flights[flights.length - 1]!.land : 0;
  return { flights, totalMs, sounds: flights.length, rewards };
}

/** How much has landed `t` ms into the burst: the HUD's XP and Waypoints count up by exactly this. */
export function landedBy(plan: BurstPlan, t: number): Rewards {
  if (plan.flights.length === 0) {
    const share = plan.totalMs > 0 ? Math.min(1, Math.max(0, t / plan.totalMs)) : 1;
    return { xp: Math.round(plan.rewards.xp * share), waypoints: Math.round(plan.rewards.waypoints * share) };
  }
  const landed = { xp: 0, waypoints: 0 };
  for (const flight of plan.flights) if (flight.land <= t) landed[flight.kind] += flight.value;
  return landed;
}

/** A point on screen, in dp. */
type ScreenPoint = { x: number; y: number };

/** Each piece scatters in its own direction, spread by the golden angle, a little further every third. */
const GOLDEN = 2.399963;
/** Points along each scatter and magnet arc: enough for a smooth curve on the native driver. */
const SCATTER_STEPS = 3;
const ARC_STEPS = 8;

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * A flight's path as the native driver's keyframes (ms → dp): out from `origin` on its scatter, a pause, then an eased
 * arc that bows up into `target`.
 */
export function flightPath(flight: Flight, i: number, origin: ScreenPoint, target: ScreenPoint) {
  const angle = i * GOLDEN;
  const reach = 48 + (i % 3) * 18;
  const out = { x: origin.x + Math.cos(angle) * reach, y: origin.y + Math.sin(angle) * reach };
  const bend = { x: (out.x + target.x) / 2 + (i % 2 === 0 ? -40 : 40), y: Math.min(out.y, target.y) - 60 };
  const scatterEnd = flight.launch + (flight.magnet - flight.launch) * 0.6;
  const inputs = [0, flight.launch];
  const xs = [origin.x, origin.x];
  const ys = [origin.y, origin.y];
  for (let s = 1; s <= SCATTER_STEPS; s++) {
    const u = easeOut(s / SCATTER_STEPS);
    inputs.push(flight.launch + ((scatterEnd - flight.launch) * s) / SCATTER_STEPS);
    xs.push(origin.x + (out.x - origin.x) * u);
    ys.push(origin.y + (out.y - origin.y) * u);
  }
  inputs.push(flight.magnet);
  xs.push(out.x);
  ys.push(out.y);
  for (let s = 1; s <= ARC_STEPS; s++) {
    const u = easeInOut(s / ARC_STEPS);
    inputs.push(flight.magnet + ((flight.land - flight.magnet) * s) / ARC_STEPS);
    xs.push((1 - u) ** 2 * out.x + 2 * (1 - u) * u * bend.x + u ** 2 * target.x);
    ys.push((1 - u) ** 2 * out.y + 2 * (1 - u) * u * bend.y + u ** 2 * target.y);
  }
  return { inputs, xs, ys };
}

