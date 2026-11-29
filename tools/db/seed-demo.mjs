// `npm run db:seed-demo` (#370): adds about 30 demo players around Sheffield to the database at DATABASE_URL (read from
// .env if present), so the leaderboard and public profiles have people on them. `npm run db:seed-demo -- --remove`
// deletes exactly those rows again. Both apply any pending migrations first, as `npm run db:migrate` does (the demo
// marker is migrations/007_social.sql). Types in seed-demo.d.mts.
//
// Every demo player is marked `players.demo`, and every other row the seed writes (finds, badges) belongs to one, so
// removing the demo players' rows removes everything it wrote. A demo device id isn't a UUID, so no phone can sign in
// as a demo player. The rows come from fixed seeds and dates, and a re-run replaces them in one transaction, so
// seeding twice leaves the same rows as seeding once.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { cellToChildren, cellToLatLng, greatCircleDistance, gridDisk, latLngToCell } from "h3-js";
import { migrate, postgresDb } from "../../src/server/db/migrations.mjs";
import { hashString, seededRandom } from "../creatures/seed.mjs";

/** Sheffield city centre, and how far from it the demo players' areas reach. */
const CENTRE = [53.3811, -1.4701];
const RADIUS_KM = 6;
const AREA_RESOLUTION = 7;
const FIND_RESOLUTION = 9;
const TIERS = ["common", "uncommon", "rare", "legendary"];
/** The seeded history ends at a fixed time, so every run writes the same rows. */
const UNTIL = Date.parse("2026-11-29T17:00:00Z");
const DAY = 86_400_000;
/** A demo player stops before this many finds, however far their level is. */
const MAX_FINDS = 120;

/** The demo players: a Sheffield-flavoured display name, and the level their finds add up to. */
const PLAYERS = [
  ["SteelCityStroller", 10],
  ["ginnel_ghost", 10],
  ["Kelham Kat", 10],
  ["RelishTheWalk", 9],
  ["snicket_seeker", 9],
  ["Endcliffe Ellie", 8],
  ["Crookes Rambler", 8],
  ["Sharrow Vale Sam", 7],
  ["Neepsend Nomad", 7],
  ["eyup_explorer", 7],
  ["Meersbrook Mo", 6],
  ["Abbeydale Ada", 6],
  ["Nether Edge Ned", 6],
  ["Botanical Bea", 5],
  ["Hillsborough Hal", 5],
  ["Walkley Wanda", 5],
  ["mardy_magpie", 4],
  ["Heeley Holly", 4],
  ["Broomhill Bex", 4],
  ["Park Hill Priya", 4],
  ["Attercliffe Alf", 3],
  ["Norfolk Park Noor", 3],
  ["chuffed2bits", 3],
  ["Pitsmoor Pat", 3],
  ["Ecclesall Elsie", 2],
  ["Gleadless Gem", 2],
  ["Don Valley Dev", 2],
  ["nowt_but_puddles", 1],
  ["Lady's Bridge Lou", 1],
  ["Tinsley Toni", 1],
];

function readJson(file) {
  return JSON.parse(readFileSync(path.join(process.cwd(), file), "utf8"));
}

/** A UUID (v4-shaped) that is the same on every run for the same key. */
function demoUuid(key) {
  const hex = createHash("sha256").update(`demo:${key}`).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function slugOf(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The res-7 areas whose centres lie within RADIUS_KM of Sheffield city centre. */
function sheffieldAreas() {
  const centre = latLngToCell(CENTRE[0], CENTRE[1], AREA_RESOLUTION);
  return gridDisk(centre, 4)
    .filter((cell) => greatCircleDistance(cellToLatLng(cell), CENTRE, "km") <= RADIUS_KM)
    .sort();
}

function shuffled(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** A tier from the odds of the area's rarity band (the area's rarity is a fixed hash of its cell). */
function tierIn(area, progression, random) {
  const rarity = hashString(area) % 100;
  const band = progression.bands.filter((candidate) => candidate.minRarity <= rarity).at(-1) ?? progression.bands[0];
  let roll = random();
  for (const tier of TIERS) {
    roll -= band.odds[tier] ?? 0;
    if (roll < 0) return tier;
  }
  return TIERS.at(-1);
}

/** A find's XP by the Progression rules, as src/server/xp.ts `xpFor` computes it. */
function xpOf(progression, tier, { isNewFamily, isNewArea, repeatsOfSpecies }) {
  const decayed = progression.xpPerTier[tier] * progression.repeatDecay ** repeatsOfSpecies;
  const bonus = 1 + (isNewFamily ? progression.newFamilyBonus : 0) + (isNewArea ? progression.newAreaBonus : 0);
  return Math.round(decayed * bonus);
}

/** A demo player's history from `random`: their finds in order, each with its XP, Waypoints and any badge it dropped. */
function historyOf(level, { catalogue, progression, areas }, random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const species = catalogue.filter((entry) => entry.kind === "species");
  const families = catalogue.filter((entry) => entry.kind === "family");
  const favourite = pick(families).family;
  const favourites = [...species, ...families].filter((entry) => entry.family === favourite);
  const reach = Math.min(areas.length, Math.max(1, Math.round(level * 1.3 + random() * 3 - 1)));
  const home = shuffled(areas, random).slice(0, reach);
  const floor = progression.levelThresholds[level - 1];
  const ceiling = progression.levelThresholds[level] ?? floor + 600;

  const finds = [];
  let xp = 0;
  for (let attempt = 0; attempt < 4000 && finds.length < MAX_FINDS; attempt++) {
    if (xp >= floor && finds.length >= home.length) break;
    const area = finds.length < home.length ? home[finds.length] : pick(home);
    const unmet = [...species, ...families].filter((entry) => !finds.some((find) => find.local.id === entry.id));
    const roll = random();
    const local =
      roll < 0.3 ? pick(favourites) : roll < 0.65 && unmet.length > 0 ? pick(unmet) : pick(random() < 0.6 ? species : families);
    const tier = tierIn(area, progression, random);
    const repeatsOfSpecies = finds.filter((find) => find.local.id === local.id).length;
    const isNewFamily = !finds.some((find) => find.local.family === local.family);
    const earned = xpOf(progression, tier, {
      isNewFamily,
      isNewArea: !finds.some((find) => find.area === area),
      repeatsOfSpecies,
    });
    if (earned === 0 || xp + earned >= ceiling) continue;
    const family = families.find((entry) => entry.family === local.family);
    finds.push({
      local,
      area,
      h3: pick(cellToChildren(area, FIND_RESOLUTION)),
      tier,
      xp: earned,
      waypoints: repeatsOfSpecies === 0 ? progression.waypointsPerTier[tier] : 0,
      badge: isNewFamily && family ? { id: `${local.family}-badge`, name: `${family.name} Badge`, tier: tierIn(area, progression, random) } : null,
    });
    xp += earned;
  }

  const joined = UNTIL - (5 + level * 2 + Math.floor(random() * 10)) * DAY;
  const times = finds.map(() => joined + DAY / 2 + random() * (UNTIL - joined - DAY / 2)).sort((a, b) => a - b);
  return { joined, xp, finds: finds.map((find, i) => ({ ...find, takenAt: times[i] })) };
}

/** The history of the first of a few fixed seeds whose finds reach the player's level. */
function historyAt(name, level, deps) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const history = historyOf(level, deps, seededRandom(hashString(`demo:${name}:${attempt}`)));
    if (history.xp >= deps.progression.levelThresholds[level - 1]) return history;
  }
  throw new Error(`No seeded history reaches level ${level} for ${name}`);
}

/** Every demo player's rows, built from the shipped catalogue and Progression. */
function demoRows() {
  const catalogue = readJson("catalogue/locals.v1.json");
  const progression = readJson("fixtures/progression/default.v1.json");
  const areas = sheffieldAreas();
  const rows = { players: [], finds: [], badges: [] };
  for (const [name, level] of PLAYERS) {
    const slug = slugOf(name);
    const playerId = demoUuid(`player:${slug}`);
    const { joined, finds } = historyAt(name, level, { catalogue, progression, areas });
    rows.players.push({
      id: playerId,
      device_id: `demo:${slug}`,
      display_name: name,
      waypoints: finds.reduce((sum, find) => sum + find.waypoints, 0),
      created_at: new Date(joined).toISOString(),
    });
    finds.forEach((find, i) => {
      const findId = demoUuid(`find:${slug}:${i}`);
      const takenAt = new Date(find.takenAt).toISOString();
      rows.finds.push({
        id: findId,
        player_id: playerId,
        client_id: demoUuid(`client:${slug}:${i}`),
        h3: find.h3,
        local_id: find.local.id,
        marker: find.local.kind === "species" ? find.local.id : null,
        taken_at: takenAt,
        tier: find.tier,
        xp: find.xp,
        waypoints: find.waypoints,
      });
      if (!find.badge) return;
      rows.badges.push({
        id: demoUuid(`badge:${slug}:${i}`),
        player_id: playerId,
        find_id: findId,
        loot_id: find.badge.id,
        name: find.badge.name,
        tier: find.badge.tier,
        created_at: takenAt,
      });
    });
  }
  return rows;
}

/** Deletes every demo player and every row that belongs to one, and counts the players it removed. */
export async function removeDemo(db) {
  return db.transaction(async (tx) => {
    const ofDemoPlayers = "player_id in (select id from players where demo)";
    await tx.query(`delete from loot where ${ofDemoPlayers}`);
    await tx.query(`delete from finds where ${ofDemoPlayers}`);
    const removed = await tx.query("delete from players where demo returning id");
    return { players: removed.length };
  });
}

/** Writes the demo players, replacing any already there (so a re-run adds nothing new), and counts what it wrote. */
export async function seedDemo(db) {
  const rows = demoRows();
  await db.transaction(async (tx) => {
    await removeDemo(tx);
    await tx.query(
      `insert into players (id, device_id, display_name, demo, waypoints, created_at)
       select id, device_id, display_name, true, waypoints, created_at
         from jsonb_to_recordset($1::text::jsonb)
           as t(id uuid, device_id text, display_name text, waypoints integer, created_at timestamptz)`,
      [JSON.stringify(rows.players)],
    );
    await tx.query(
      `insert into finds (id, player_id, client_id, h3, local_id, marker, taken_at, created_at, tier, xp, waypoints)
       select id, player_id, client_id, h3, local_id, marker, taken_at, taken_at, tier, xp, waypoints
         from jsonb_to_recordset($1::text::jsonb)
           as t(id uuid, player_id uuid, client_id uuid, h3 text, local_id text, marker text, taken_at timestamptz,
                tier text, xp integer, waypoints integer)`,
      [JSON.stringify(rows.finds)],
    );
    await tx.query(
      `insert into loot (id, player_id, find_id, kind, loot_id, name, tier, created_at)
       select id, player_id, find_id, 'badge', loot_id, name, tier, created_at
         from jsonb_to_recordset($1::text::jsonb)
           as t(id uuid, player_id uuid, find_id uuid, loot_id text, name text, tier text, created_at timestamptz)`,
      [JSON.stringify(rows.badges)],
    );
  });
  return { players: rows.players.length, finds: rows.finds.length, badges: rows.badges.length };
}

async function main(args) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set. Add it to .env (see .env.example).");
    process.exit(1);
  }
  const db = postgresDb(url);
  try {
    const applied = await migrate(db);
    if (applied.length > 0) console.log(`applied ${applied.join(", ")}`);
    if (args.includes("--remove")) {
      const { players } = await removeDemo(db);
      console.log(`removed ${players} demo players, with their finds and badges`);
    } else {
      const { players, finds, badges } = await seedDemo(db);
      console.log(`seeded ${players} demo players, with ${finds} finds and ${badges} badges`);
    }
  } finally {
    await db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
