// `npm run db:seed-demo` (#370): adds about 30 demo players around Sheffield, with clusters round other cities (#451)
// and, for the top five, London's neighbourhoods and mainland Europe (#494), to the database at DATABASE_URL (read
// from .env if present), so the leaderboard and public profiles have people on them. `npm run db:seed-demo -- --remove`
// deletes exactly those rows again. The npm script runs `npm run db:migrate` first (the demo marker is
// migrations/007_social.sql). Types in seed-demo.d.mts.
//
// Every demo player is marked `players.demo`, and every other row the seed writes (finds, badges) belongs to one, so
// removing the demo players' rows removes everything it wrote. A demo device id isn't a UUID, so no phone can sign in
// as a demo player. The rows come from fixed seeds and dates, and a re-run replaces them in one transaction, so
// seeding twice leaves the same rows as seeding once.
//
// `npm run db:seed-demo -- --device <id>` also starts the demo phone mid-game (#398): the player of that real device
// id gets the demo device's past finds (src/server/demo-seed.mjs), replacing any it was seeded before. They're
// marked `finds.demo`, so `-- --remove` deletes them too, and leaves the finds the phone made itself.
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { cellToChildren, cellToLatLng, greatCircleDistance, gridDisk, latLngToCell } from "h3-js";
import { postgresDb } from "../../src/server/db/migrations.mjs";
import { readJson, removeDemoDevices, seedDemoDevice, xpOf } from "../../src/server/demo-seed.mjs";
import { hashString, seededRandom } from "../creatures/seed.mjs";
import { demoClusters, shuffled, travelledClusters } from "./clusters.mjs";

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

/** A demo player's history from `random`: their finds in order, each with its XP, Waypoints and any badge it dropped. */
function historyOf(level, { catalogue, progression, areas, away }, random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const species = catalogue.filter((entry) => entry.kind === "species");
  const families = catalogue.filter((entry) => entry.kind === "family");
  const locals = [...species, ...families];
  const favourite = pick(families).family;
  const favourites = locals.filter((entry) => entry.family === favourite);
  const reach = Math.min(areas.length, Math.max(1, Math.round(level * 1.3 + random() * 3 - 1)));
  const home = [...shuffled(areas, random).slice(0, reach), ...away];
  const floor = progression.levelThresholds[level - 1];
  const ceiling = progression.levelThresholds[level] ?? floor + 600;

  const finds = [];
  let xp = 0;
  for (let attempt = 0; attempt < 4000 && finds.length < MAX_FINDS; attempt++) {
    if (xp >= floor && finds.length >= home.length) break;
    const area = finds.length < home.length ? home[finds.length] : pick(home);
    const unmet = locals.filter((entry) => !finds.some((find) => find.local.id === entry.id));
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

/**
 * The history of the first of a few fixed seeds whose finds reach the player's level and, given `everywhere`, every one
 * of their areas away (#494: a level's XP can run out before the last of a top player's clusters).
 */
function historyAt(name, level, deps, { everywhere = false } = {}) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const history = historyOf(level, deps, seededRandom(hashString(`demo:${name}:${attempt}`)));
    if (history.xp < deps.progression.levelThresholds[level - 1]) continue;
    if (!everywhere || deps.away.every((area) => history.finds.some((find) => find.area === area))) return history;
  }
  throw new Error(`No seeded history reaches level ${level}${everywhere ? " and every area away" : ""} for ${name}`);
}

/**
 * How many clusters of areas round other cities a player of `level` has (#451), the keener the further they've been,
 * and how big: a level 1 or 2 player's one trip is a small one, so a newcomer still has under 5 areas.
 */
const clustersFor = (level) => (level >= 8 ? 6 : level >= 5 ? 4 : level >= 3 ? 2 : 1);
const clusterMost = (level) => (level >= 3 ? undefined : 2);
/**
 * The top five by XP, at levels 9 and 10, have been further (#494), with city clusters of up to `TRAVELLED_MOST` areas
 * (one fewer than #451's), so their level's XP reaches every area of all of them.
 */
const travels = (level) => level >= 9;
const TRAVELLED_MOST = 5;

/** Every demo player's rows, built from the shipped catalogue and Progression. */
function demoRows() {
  const catalogue = readJson("catalogue/locals.v1.json");
  const progression = readJson("fixtures/progression/default.v1.json");
  const areas = sheffieldAreas();
  const rows = { players: [], finds: [], badges: [] };
  for (const [name, level] of PLAYERS) {
    const slug = slugOf(name);
    const playerId = demoUuid(`player:${slug}`);
    const travelled = travels(level);
    const clusters = travelled
      ? travelledClusters(name, { most: TRAVELLED_MOST })
      : demoClusters(name, clustersFor(level), { most: clusterMost(level) });
    const away = clusters.flatMap((cluster) => cluster.cells);
    const { joined, finds } = historyAt(name, level, { catalogue, progression, areas, away }, { everywhere: travelled });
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
async function removeDemoPlayers(tx) {
  const ofDemoPlayers = "player_id in (select id from players where demo)";
  await tx.query(`delete from loot where ${ofDemoPlayers}`);
  await tx.query(`delete from finds where ${ofDemoPlayers}`);
  const removed = await tx.query("delete from players where demo returning id");
  return removed.length;
}

/** Deletes every demo player and every row that belongs to one, and every seeded device's past finds; counts them. */
export async function removeDemo(db) {
  return db.transaction(async (tx) => ({
    players: await removeDemoPlayers(tx),
    deviceFinds: await removeDemoDevices(tx),
  }));
}

/**
 * Writes the demo players, replacing any already there (so a re-run adds nothing new), and, given a device, that
 * device's past finds (replacing any it was seeded before); counts what it wrote.
 */
export async function seedDemo(db, { device } = {}) {
  const rows = demoRows();
  const seeded = await db.transaction(async (tx) => {
    await removeDemoPlayers(tx);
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
    return device ? seedDemoDevice(tx, device) : undefined;
  });
  return { players: rows.players.length, finds: rows.finds.length, badges: rows.badges.length, device: seeded };
}

async function main(args) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set. Add it to .env (see .env.example).");
    process.exit(1);
  }
  const { values } = parseArgs({ args, options: { device: { type: "string" }, remove: { type: "boolean" } } });
  const db = postgresDb(url);
  try {
    if (values.remove) {
      const { players, deviceFinds } = await removeDemo(db);
      console.log(`removed ${players} demo players, with their finds and badges, and ${deviceFinds} seeded device finds`);
    } else {
      const seeded = await seedDemo(db, { device: values.device });
      console.log(`seeded ${seeded.players} demo players, with ${seeded.finds} finds and ${seeded.badges} badges`);
      if (seeded.device) {
        const { finds, badges, waypoints } = seeded.device;
        console.log(`seeded the demo device with ${finds} past finds, ${badges} badges and ${waypoints} Waypoints`);
      }
    }
  } finally {
    await db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
