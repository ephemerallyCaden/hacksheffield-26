import "server-only";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { cellToParent, getResolution, isValidCell } from "h3-js";
import { FindRequest } from "../../contracts/find-request";
import { FindResult } from "../../contracts/find-result";
import type { PlaceFact } from "../../contracts/hex-info";
import type { CatalogueEntry, LocalCatalogue } from "../../contracts/local-catalogue";
import type { ItemCategory } from "../../contracts/item-category";
import type { Loot } from "../../contracts/loot";
import { CATEGORY_ROLE } from "../../contracts/role";
import { Tier } from "../../contracts/tier";
import { classifySnapshot, type ClassifyOutcome, type Snapshot } from "@/server/ai/classify";
import { getOrCreatePlayer, type Db } from "@/server/db";
import { loadEnv, type EnvSource } from "@/server/env";
import { osGridRefOfCell } from "@/server/gridref";
import { getHexInfo } from "@/server/hexes";
import { rollLoot } from "@/server/loot";
import { requirePlayer } from "@/server/player";
import { getProgress } from "@/server/profile";
import { loadProgression, rollTier } from "@/server/progression";
import { levelFor, titleFor, xpFor } from "@/server/xp";

/** The largest snapshot accepted (SPEC: multipart JPEG ≤ 1 MB). */
const MAX_SNAPSHOT_BYTES = 1024 * 1024;

const FIND_RESOLUTION = 9;
/** The res-7 area a find counts towards for the new-area XP bonus (the same area other players see, P1). */
const AREA_RESOLUTION = 7;
const DEFAULT_SNAPSHOT_DIR = path.join(process.cwd(), "data", "snapshots");

export type FindDeps = {
  db: Db;
  catalogue: LocalCatalogue;
  /** Where `APP_SHARED_SECRET`, `SNAPSHOT_DIR` and `DEMO_MODE` are read from; defaults to `process.env`. */
  env?: EnvSource;
  /** Injected seed for the tier and loot rolls; a seed derived from the find's `clientId` by default. */
  seed?: number;
  /** Injected clock for how old an unfinished find is; the system clock by default. */
  now?: () => Date;
};

type StoredFind = { id: string; player_id: string; result: FindResult | string | null; created_at: Date | string };

/** How long an unfinished find belongs to its first request before a retry may classify it again (server worst case ~16 s). */
const IN_FLIGHT_MS = 30_000;

function problem(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

function snapshotDir(env: EnvSource): string {
  return path.resolve(loadEnv(env).SNAPSHOT_DIR ?? DEFAULT_SNAPSHOT_DIR);
}

/** Results stored before #230 list `item` loot, which Waypoints replaced; those entries are dropped, anything else still has to match. */
function withoutLegacyItems(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const local = (raw as { local?: unknown }).local;
  if (typeof local !== "object" || local === null) return raw;
  const loot = (local as { loot?: unknown }).loot;
  if (!Array.isArray(loot)) return raw;
  const kept = loot.filter(
    (entry: unknown) => !(typeof entry === "object" && entry !== null && (entry as { kind?: unknown }).kind === "item"),
  );
  return { ...raw, local: { ...local, loot: kept } };
}

function parseResult(value: FindResult | string): FindResult {
  return FindResult.parse(withoutLegacyItems(typeof value === "string" ? JSON.parse(value) : value));
}

/** A stable loot seed per find, so a retried find could never roll different loot. */
function seedOf(clientId: string): number {
  return createHash("sha256").update(clientId).digest().readUInt32BE(0);
}

/** Species first, then the family's fallback Local; null when nothing in the catalogue matches. */
function resolveLocal(outcome: Extract<ClassifyOutcome, { status: "classified" }>, catalogue: LocalCatalogue) {
  const { speciesId, family } = outcome.result;
  const species = catalogue.find((entry) => entry.kind === "species" && entry.id === speciesId);
  if (species) return species;
  return catalogue.find((entry) => entry.kind === "family" && entry.family === family) ?? null;
}

/**
 * The tier `DEMO_FORCE_TIER` (`<speciesId>=<tier>,…`) forces for a Local, honoured only under `DEMO_MODE`, for filming
 * (#329); null when nothing is forced.
 */
function forcedTier(env: EnvSource, localId: string): Tier | null {
  const { DEMO_MODE, DEMO_FORCE_TIER } = loadEnv(env);
  if (!DEMO_MODE || !DEMO_FORCE_TIER) return null;
  for (const pair of DEMO_FORCE_TIER.split(",")) {
    const [id, tier] = pair.split("=").map((part) => part.trim());
    if (id !== localId) continue;
    const parsed = Tier.safeParse(tier);
    if (parsed.success) return parsed.data;
  }
  return null;
}

/**
 * The species or family a detector-placed "!" names (a family such as `church-chapel` for the Cathedral, #310),
 * trusted without asking the AI (#307); null for any other marker. Never a unique: where one lives is server-only.
 */
function detectedLocal(marker: string, catalogue: LocalCatalogue): CatalogueEntry | null {
  return catalogue.find((entry) => (entry.kind === "species" || entry.kind === "family") && entry.id === marker) ?? null;
}

type ParsedFind = { request: FindRequest; snapshot: Blob };

async function parseFind(req: Request): Promise<ParsedFind | Response> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return problem(400, "Expected a multipart form with the find fields and a snapshot");
  }
  const snapshot = form.get("snapshot");
  if (!(snapshot instanceof Blob) || snapshot.size === 0) return problem(400, "Missing snapshot");
  if (snapshot.size > MAX_SNAPSHOT_BYTES) return problem(413, "Snapshot is over 1 MB");

  const simulated = form.get("simulated");
  const offline = form.get("offline");
  const parsed = FindRequest.safeParse({
    clientId: form.get("clientId"),
    h3: form.get("h3"),
    takenAt: form.get("takenAt"),
    simulated: simulated === "true" ? true : simulated === "false" ? false : simulated,
    marker: form.get("marker"),
    offline: offline === "true" ? true : offline === "false" ? false : (offline ?? undefined),
  });
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    return problem(400, `Invalid find fields: ${fields}`);
  }
  const { h3 } = parsed.data;
  if (!isValidCell(h3) || getResolution(h3) !== FIND_RESOLUTION) {
    return problem(400, `h3 must be a resolution-${FIND_RESOLUTION} cell`);
  }
  return { request: parsed.data, snapshot };
}

async function metFamilies(db: Db, catalogue: LocalCatalogue, playerId: string): Promise<ItemCategory[]> {
  const rows = await db.query<{ local_id: string }>(
    "select distinct local_id from finds where player_id = $1 and local_id is not null",
    [playerId],
  );
  return rows.flatMap((row) => catalogue.find((entry) => entry.id === row.local_id)?.family ?? []);
}

/** What a Local says about a hex nobody has documented (SPEC.md → Game rules, "Place lore"). */
const NO_PLACE_LORE = "Nobody has written about this place yet.";

/** The model's line about the place, else the first sourced fact as written, else the "nobody has written" line. */
function placeLoreOf(modelLore: string | undefined, facts: PlaceFact[]): string {
  if (facts.length === 0) return NO_PLACE_LORE;
  return modelLore ?? facts[0]!.text;
}

/** The badge a player earns for their first Local in a named place. */
function placeBadge(placeName: string): Loot {
  const slug = placeName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return { kind: "badge", id: `place-${slug}`, name: `${placeName} Badge` };
}

/** Whether none of the player's earlier Locals were met in a hex of this named place. */
async function isFirstInPlace(db: Db, playerId: string, placeName: string, env: EnvSource): Promise<boolean> {
  const rows = await db.query<{ h3: string }>(
    "select distinct h3 from finds where player_id = $1 and local_id is not null",
    [playerId],
  );
  for (const row of rows) {
    if ((await getHexInfo(row.h3, { env })).placeName === placeName) return false;
  }
  return true;
}

/** How many of the player's other finds (never this one) already met this Local, in any hex. */
async function earlierMeetings(db: Db, playerId: string, local: CatalogueEntry, findId: string): Promise<number> {
  const [row] = await db.query<{ count: number | string }>(
    "select count(*) as count from finds where player_id = $1 and local_id = $2 and id <> $3",
    [playerId, local.id, findId],
  );
  return Number(row?.count ?? 0);
}

/**
 * Handles POST /api/finds: authenticates the device (with the shared secret, C6), stores the snapshot
 * privately under `SNAPSHOT_DIR`, identifies the Local in it and returns a `FindResult`. Idempotent on `clientId`.
 */
export async function handlePostFind(req: Request, deps: FindDeps): Promise<Response> {
  const env = deps.env ?? process.env;
  const caller = requirePlayer(req, { write: true, env });
  if (caller instanceof Response) return caller;

  const parsed = await parseFind(req);
  if (parsed instanceof Response) return parsed;
  const { request, snapshot } = parsed;
  const { db, catalogue } = deps;
  const player = await getOrCreatePlayer(db, caller.deviceId);

  const [existing] = await db.query<StoredFind>(
    "select id, player_id, result, created_at from finds where client_id = $1",
    [request.clientId],
  );
  if (existing && existing.player_id !== player.id) return problem(409, "clientId belongs to another find");
  if (existing?.result) return Response.json(parseResult(existing.result));
  const now = deps.now ? deps.now() : new Date();
  if (existing && now.getTime() - new Date(existing.created_at).getTime() < IN_FLIGHT_MS) {
    return Response.json({ status: "developing" } satisfies FindResult);
  }

  const bytes = Buffer.from(await snapshot.arrayBuffer());
  const mimeType: Snapshot["mimeType"] = snapshot.type === "image/png" ? "image/png" : "image/jpeg";
  const dir = snapshotDir(env);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${request.clientId}.${mimeType === "image/png" ? "png" : "jpg"}`), bytes);

  let findId = existing?.id;
  if (!findId) {
    const [row] = await db.query<{ id: string }>(
      `insert into finds (player_id, client_id, h3, marker, simulated, taken_at) values ($1, $2, $3, $4, $5, $6)
       on conflict (client_id) do nothing returning id`,
      [player.id, request.clientId, request.h3, request.marker, request.simulated, request.takenAt],
    );
    if (!row) {
      const [raced] = await db.query<StoredFind>("select id, player_id, result from finds where client_id = $1", [
        request.clientId,
      ]);
      if (raced?.result && raced.player_id === player.id) return Response.json(parseResult(raced.result));
      return problem(409, "This find is already being processed");
    }
    findId = row.id;
  }

  const hex = await getHexInfo(request.h3, { env });
  const placeFacts = hex.placeFacts ?? [];
  let local = detectedLocal(request.marker, catalogue);
  let modelLore: string | undefined;
  if (!local) {
    const outcome = await classifySnapshot(
      { base64: bytes.toString("base64"), mimeType },
      { catalogue, marker: { label: request.marker }, env, placeFacts },
    );
    if (outcome.status === "developing") return Response.json({ status: "developing" } satisfies FindResult);
    local = resolveLocal(outcome, catalogue);
    modelLore = outcome.result.placeLore;
  }
  if (existing) await db.query("delete from loot where find_id = $1", [findId]);

  let result: FindResult;
  let tier: Tier | null = null;
  let xpGained = 0;
  let waypoints = 0;
  if (!local) {
    result = { status: "miss" };
  } else {
    const timesMet = (await earlierMeetings(db, player.id, local, findId)) + 1;
    const repeat = timesMet > 1;
    const seed = deps.seed ?? seedOf(request.clientId);
    const drops = repeat
      ? []
      : rollLoot({ catalogue, family: local.family, metFamilies: await metFamilies(db, catalogue, player.id) });
    if (!repeat && hex.placeName && (await isFirstInPlace(db, player.id, hex.placeName, env))) {
      drops.push(placeBadge(hex.placeName));
    }
    const progression = await loadProgression();
    const tierOf = (rollSeed: number): Tier =>
      rollTier({ progression, seed: rollSeed, rarity: hex.rarity, category: local.family, offline: request.offline });
    tier = tierOf(seed);
    const forced = forcedTier(env, local.id);
    if (forced) {
      console.info(`[demo] tier forced: ${local.id} → ${forced}`);
      tier = forced;
    }
    const loot = drops.map((item, i) => ({ ...item, tier: tierOf(seed + 1 + i) }));

    const before = await getProgress(db, catalogue, player.id);
    const area = cellToParent(request.h3, AREA_RESOLUTION);
    xpGained = xpFor({
      progression,
      tier,
      isNewFamily: !before.met.some((met) => catalogue.find((entry) => entry.id === met.localId)?.family === local.family),
      isNewArea: !before.met.some((met) => cellToParent(met.h3, AREA_RESOLUTION) === area),
      repeatsOfSpecies: before.met.filter((met) => met.localId === local.id).length,
    });
    waypoints = repeat ? 0 : progression.waypointsPerTier[tier] * (request.offline ? progression.offGridMultiplier : 1);
    const totalXp = before.xp + xpGained;
    const role = CATEGORY_ROLE[local.family];
    const roleCounts = { ...before.roleCounts, [role]: before.roleCounts[role] + 1 };
    const title = titleFor(roleCounts);
    result = {
      status: "local",
      local: {
        localId: local.id,
        kind: local.kind,
        name: local.name,
        tier,
        stamp: {
          date: new Date(request.takenAt).toISOString().slice(0, 10),
          gridRef: osGridRefOfCell(request.h3),
          ...(hex.placeName ? { place: hex.placeName } : {}),
        },
        loot,
        waypoints,
        placeLore: placeLoreOf(modelLore, placeFacts),
        xpGained,
        totalXp,
        ...levelFor({ progression, totalXp, xpGained }),
        role,
        roleCount: roleCounts[role],
        title,
        titleChanged: title !== titleFor(before.roleCounts),
        timesMet,
        repeat,
      },
    };
  }

  const loot = result.status === "local" ? (result.local?.loot ?? []) : [];
  await db.transaction(async (tx) => {
    for (const item of loot) {
      await tx.query("insert into loot (player_id, find_id, kind, loot_id, name, tier) values ($1, $2, $3, $4, $5, $6)", [
        player.id,
        findId,
        item.kind,
        item.id,
        item.name,
        item.tier,
      ]);
    }
    await tx.query(
      `with paid as (
         update finds set local_id = $1, tier = $2, xp = $3, waypoints = $4, result = $5::jsonb
          where id = $6 and result is null
          returning player_id, waypoints
       )
       update players set waypoints = players.waypoints + paid.waypoints from paid where players.id = paid.player_id`,
      [result.status === "local" ? result.local?.localId : null, tier, xpGained, waypoints, JSON.stringify(result), findId],
    );
  });
  return Response.json(result);
}
