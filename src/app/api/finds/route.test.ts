import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, type MockInstance, test, vi } from "vitest";
import { FindResult } from "../../../../contracts/find-result";
import { HexInfoSample } from "../../../../contracts/hex-info";
import { PlayerProfile } from "../../../../contracts/player-profile";
import * as finds from "@/app/api/finds/route";
import * as me from "@/app/api/me/route";
import { classifySnapshot, type ClassifyOutcome } from "@/server/ai/classify";
import { loadCatalogue } from "@/server/catalogue";
import { getOrCreatePlayer, serverDb, type Db } from "@/server/db";
import { handlePostFind } from "@/server/finds";
import { resetDb } from "@/server/db/testing";
import { loadProgression } from "@/server/progression";
import { xpFor } from "@/server/xp";

/** The AI classifier, wrapped so a test can see whether a find asked it and swap its answer (#307). */
const classifier = vi.hoisted(() => ({ actual: null as unknown as typeof classifySnapshot }));
vi.mock("@/server/ai/classify", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/ai/classify")>();
  classifier.actual = actual.classifySnapshot;
  return { ...actual, classifySnapshot: vi.fn(actual.classifySnapshot) };
});
const classifyMock = vi.mocked(classifySnapshot);

const URL_FINDS = "http://127.0.0.1:3000/api/finds";
const URL_ME = "http://127.0.0.1:3000/api/me";
const SECRET = "test-shared-secret";
const CONE_H3 = "89195da49b7ffff";
const CATHEDRAL_H3 = "8919420c973ffff";
const RES7_H3 = "87195da49ffffff";
const TAKEN_AT = "2026-11-28T14:05:00Z";

/** Stand-in AR-view grab: a tiny JPEG-shaped payload. In DEMO_MODE=fixtures identify keys off the marker. */
const SNAPSHOT = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x18, 0xff, 0xd9]);

let snapshotDir: string;
let sequence = 0;

/** Deterministic, unique UUIDs per test so the shared server database never mixes players or finds. */
function uuid(): string {
  sequence += 1;
  return `00000000-0000-4000-8000-${sequence.toString(16).padStart(12, "0")}`;
}

type Fields = { clientId: string; h3: string; takenAt: string; simulated: boolean; marker: string };

function fields(overrides: Partial<Fields> = {}): Fields {
  return { clientId: uuid(), h3: CONE_H3, takenAt: TAKEN_AT, simulated: true, marker: "traffic-cone", ...overrides };
}

function postFind(
  deviceId: string | null,
  body: Fields,
  { secret = SECRET, snapshot = SNAPSHOT }: { secret?: string | null; snapshot?: Uint8Array<ArrayBuffer> } = {},
): Promise<Response> {
  const form = new FormData();
  form.set("clientId", body.clientId);
  form.set("h3", body.h3);
  form.set("takenAt", body.takenAt);
  form.set("simulated", String(body.simulated));
  form.set("marker", body.marker);
  form.set("snapshot", new Blob([snapshot], { type: "image/jpeg" }), "snapshot.jpg");
  const headers = new Headers();
  if (deviceId) headers.set("X-Device-Id", deviceId);
  if (secret) headers.set("X-App-Secret", secret);
  return finds.POST(new Request(URL_FINDS, { method: "POST", headers, body: form }));
}

async function profileOf(deviceId: string): Promise<PlayerProfile> {
  const res = await me.GET(new Request(URL_ME, { headers: { "X-Device-Id": deviceId } }));
  expect(res.status).toBe(200);
  return PlayerProfile.parse(await res.json());
}

function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((entry) => path.join(dir, entry))
    .filter((file) => statSync(file).isFile());
}

function holdsSnapshot(file: string): boolean {
  return Buffer.from(SNAPSHOT).equals(readFileSync(file));
}

let db: Db;

function stubServerEnv(): void {
  vi.stubEnv("DEMO_MODE", "fixtures");
  vi.stubEnv("__NEXT_PRIVATE_ORIGIN", "http://127.0.0.1:3000");
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("APP_SHARED_SECRET", SECRET);
  vi.stubEnv("SNAPSHOT_DIR", snapshotDir);
}

beforeAll(async () => {
  snapshotDir = mkdtempSync(path.join(tmpdir(), "finds-snapshots-"));
  stubServerEnv();
  db = await serverDb();
}, 30_000);

afterAll(() => {
  rmSync(snapshotDir, { recursive: true, force: true });
});

beforeEach(async () => {
  stubServerEnv();
  await resetDb(db);
});

describe("POST /api/finds", () => {
  test("Given no device id or a wrong shared secret, when POST /api/finds is called, then it returns 401. A snapshot over 1 MB returns 413, and an h3 that isn't a resolution-9 cell returns 400", async () => {
    const deviceId = uuid();
    expect((await postFind(null, fields())).status).toBe(401);
    expect((await postFind(deviceId, fields(), { secret: "wrong-secret" })).status).toBe(401);
    expect((await postFind(deviceId, fields(), { secret: null })).status).toBe(401);

    const tooBig = new Uint8Array(1024 * 1024 + 1);
    tooBig.set(SNAPSHOT.subarray(0, 4));
    expect((await postFind(deviceId, fields(), { snapshot: tooBig })).status).toBe(413);

    expect((await postFind(deviceId, fields({ h3: RES7_H3 }))).status).toBe(400);
  });

  test('POST /api/finds with marker: "traffic cone" returns 400 naming the field', async () => {
    const res = await postFind(uuid(), fields({ marker: "traffic cone" }));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/\bmarker\b/);
  });

  test("Given DEMO_MODE=fixtures and a cone snapshot, then it returns status local with the Local's name, stamp {date, gridRef} and its loot, and the snapshot is stored privately under SNAPSHOT_DIR (not under public/)", async () => {
    const publicBefore = filesUnder(path.join(process.cwd(), "public")).filter(holdsSnapshot);

    const res = await postFind(uuid(), fields());
    expect(res.status).toBe(200);
    const result = FindResult.parse(await res.json());

    expect(result.status).toBe("local");
    expect(result.local).toMatchObject({ localId: "traffic-cone", name: "Conekin" });
    expect(result.local?.stamp.date).toBe("2026-11-28");
    expect(result.local?.stamp.gridRef.length).toBeGreaterThan(0);
    expect(result.local?.loot.length).toBeGreaterThan(0);

    expect(filesUnder(snapshotDir).some(holdsSnapshot)).toBe(true);
    expect(filesUnder(path.join(process.cwd(), "public")).filter(holdsSnapshot)).toEqual(publicBefore);
  });

  test("Given a find in a known H3 cell, POST /api/finds returns local.stamp.gridRef in OS grid format for that cell's centre, matching GET /api/me", async () => {
    const deviceId = uuid();
    const res = await postFind(deviceId, fields({ h3: CATHEDRAL_H3 }));
    const result = FindResult.parse(await res.json());
    expect(result.local?.stamp.gridRef).toBe("SK 35 87");

    const profile = await profileOf(deviceId);
    expect(profile.locals[0].stamp.gridRef).toBe(result.local?.stamp.gridRef);
  });

  test("Posting the same clientId twice returns the same result and stores one find", async () => {
    const deviceId = uuid();
    const body = fields();

    const first = await postFind(deviceId, body);
    const second = await postFind(deviceId, body);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const firstResult = FindResult.parse(await first.json());
    const secondResult = FindResult.parse(await second.json());

    expect(firstResult.status).toBe("local");
    expect(secondResult).toEqual(firstResult);

    const profile = await profileOf(deviceId);
    expect(profile.locals.map((local) => local.localId)).toEqual(["traffic-cone"]);
    expect(profile.loot).toHaveLength(firstResult.local?.loot.length ?? -1);
  });

  test('FindResult drops the duplicate status: a repeat meeting (the same Local again, in the same hex or another) returns status: "local" with the Local, and local.timesMet (this meeting included: 2 on the second meeting) and local.repeat: true', async () => {
    const deviceId = uuid();

    const first = FindResult.parse(await (await postFind(deviceId, fields())).json());
    expect(first.status).toBe("local");
    expect(first.local).toMatchObject({ localId: "traffic-cone", timesMet: 1 });

    const sameHex = await postFind(deviceId, fields());
    expect(sameHex.status).toBe(200);
    const second = FindResult.parse(await sameHex.json());
    expect(second.status).toBe("local");
    expect(second.local).toMatchObject({ localId: "traffic-cone", name: "Conekin", timesMet: 2, repeat: true });

    const otherHex = await postFind(deviceId, fields({ h3: CATHEDRAL_H3 }));
    expect(otherHex.status).toBe(200);
    const third = FindResult.parse(await otherHex.json());
    expect(third.status).toBe("local");
    expect(third.local).toMatchObject({ localId: "traffic-cone", name: "Conekin", timesMet: 3, repeat: true });
  });

  test("When nothing matches it returns miss", async () => {
    const deviceId = uuid();

    const miss = await postFind(deviceId, fields({ marker: "blank-wall" }));
    expect(miss.status).toBe(200);
    expect(FindResult.parse(await miss.json())).toEqual({ status: "miss" });
  });

  test("Under DEMO_MODE=fixtures with no DATABASE_URL, a find posted through POST /api/finds shows up in GET /api/me for the same device", async () => {
    const deviceId = uuid();

    const res = await postFind(deviceId, fields());
    expect(res.status).toBe(200);
    const result = FindResult.parse(await res.json());
    expect(result.status).toBe("local");

    const profile = await profileOf(deviceId);
    expect(profile.locals.map((local) => local.localId)).toContain("traffic-cone");
    expect(profile.loot.map((item) => item.id).sort()).toEqual((result.local?.loot ?? []).map((item) => item.id).sort());
  });
});

describe("Under DEMO_MODE, a find for an unknown marker is a miss (#178)", () => {
  function loggedLines(spies: Pick<MockInstance, "mock">[]): string[] {
    return spies.flatMap((spy) => spy.mock.calls.map((args) => args.map(String).join(" ")));
  }

  test('Given DEMO_MODE=fixtures and marker: "unknown" (or any id with no fixture), when POST /api/finds runs, then it returns status: "miss" and logs one line saying no fixture matched', async () => {
    for (const marker of ["unknown", "no-fixture-for-this-marker"]) {
      const spies = [vi.spyOn(console, "info"), vi.spyOn(console, "warn"), vi.spyOn(console, "error")];
      try {
        const res = await postFind(uuid(), fields({ marker }));
        expect(res.status).toBe(200);
        expect(FindResult.parse(await res.json())).toEqual({ status: "miss" });

        const fixtureLines = loggedLines(spies).filter((line) => /fixture/i.test(line) && line.includes(marker));
        expect(fixtureLines).toHaveLength(1);
        expect(fixtureLines[0]).toMatch(/\bno\b/i);
      } finally {
        for (const spy of spies) spy.mockRestore();
      }
    }
  });

  test('Given DEMO_MODE=fixtures and marker: "traffic-cone", it still returns the cone\'s Local', async () => {
    const res = await postFind(uuid(), fields({ marker: "traffic-cone" }));
    expect(res.status).toBe(200);
    const result = FindResult.parse(await res.json());
    expect(result.status).toBe("local");
    expect(result.local).toMatchObject({ localId: "traffic-cone", name: "Conekin" });
  });
});

describe("Trust the detector: a detected species skips the AI (#307)", () => {
  const DIAMOND = HexInfoSample.parse(
    JSON.parse(readFileSync(path.join(process.cwd(), "fixtures/rarity/sample.v1.json"), "utf8")),
  ).find((hex) => hex.h3 === "8919420cbb7ffff")!;

  function failIfCalled(): void {
    classifyMock.mockImplementation(() => {
      throw new Error("classifySnapshot must not be called for a detector-placed species marker");
    });
  }

  function findRequest(deviceId: string, body: Fields): Request {
    const form = new FormData();
    form.set("clientId", body.clientId);
    form.set("h3", body.h3);
    form.set("takenAt", body.takenAt);
    form.set("simulated", String(body.simulated));
    form.set("marker", body.marker);
    form.set("snapshot", new Blob([SNAPSHOT], { type: "image/jpeg" }), "snapshot.jpg");
    return new Request(URL_FINDS, { method: "POST", headers: { "X-Device-Id": deviceId, "X-App-Secret": SECRET }, body: form });
  }

  beforeEach(() => {
    classifyMock.mockClear();
  });

  afterEach(() => {
    classifyMock.mockImplementation(classifier.actual);
  });

  test("Given a FindRequest whose marker is a catalogue species id (the \"!\" came from the on-device detector), when it's posted to POST /api/finds, then the server resolves the Local straight from that species and returns local, without calling classifySnapshot", async () => {
    failIfCalled();

    const res = await postFind(uuid(), fields({ marker: "traffic-cone" }));
    expect(res.status).toBe(200);
    const result = FindResult.parse(await res.json());
    expect(result.status).toBe("local");
    expect(result.local).toMatchObject({ localId: "traffic-cone", kind: "species", name: "Conekin" });
    expect(classifyMock).not.toHaveBeenCalled();
  });

  test("Given a marker that is a catalogue family id the detector placed (church-chapel, from the Cathedral's church and heritage building classes, #310), when it's posted to POST /api/finds, then the server resolves that family's Local (Gargle) without calling classifySnapshot", async () => {
    failIfCalled();

    const res = await postFind(uuid(), fields({ h3: CATHEDRAL_H3, marker: "church-chapel" }));
    expect(res.status).toBe(200);
    const result = FindResult.parse(await res.json());
    expect(result.status).toBe("local");
    expect(result.local).toMatchObject({ localId: "church-chapel", kind: "family", name: "Gargle" });
    expect(classifyMock).not.toHaveBeenCalled();
  });

  test('Given a marker that is not a species (a tapped "!", e.g. unknown), then the server still classifies the snapshot with the AI as today (miss, family, screen and people flags)', async () => {
    for (const marker of ["unknown", "screen", "synthetic-people"]) {
      classifyMock.mockClear();
      const res = await postFind(uuid(), fields({ marker }));
      expect(res.status).toBe(200);
      expect(FindResult.parse(await res.json())).toEqual({ status: "miss" });
      expect(classifyMock).toHaveBeenCalledTimes(1);
      expect(classifyMock.mock.calls[0]![1].marker.label).toBe(marker);
    }

    const catalogue = await loadCatalogue();
    const family = catalogue.find((entry) => entry.kind === "family")!;
    classifyMock.mockClear();
    classifyMock.mockResolvedValueOnce({
      status: "classified",
      result: {
        object: "something odd",
        speciesId: "none",
        family: family.family,
        confidence: 0.6,
        evidence: "stub answer for a tapped marker",
        provider: "gemini",
        isScreen: false,
        contentFlag: "ok",
      },
    } satisfies ClassifyOutcome);
    const res = await postFind(uuid(), fields({ marker: "unknown" }));
    expect(res.status).toBe(200);
    const result = FindResult.parse(await res.json());
    expect(result.status).toBe("local");
    expect(result.local).toMatchObject({ localId: family.id, kind: "family" });
    expect(classifyMock).toHaveBeenCalledTimes(1);
  });

  test("The tier roll, badges, Waypoints, XP and place line work the same for a trusted find as for a classified one (the place line comes from the hex's sourced facts when there's no AI text)", async () => {
    const catalogue = await loadCatalogue();
    const cone = catalogue.find((entry) => entry.kind === "species" && entry.id === "traffic-cone")!;
    const facts = DIAMOND.placeFacts ?? [];
    expect(facts.length).toBeGreaterThan(0);
    const deps = { db, catalogue, seed: 42, now: () => new Date("2026-11-28T14:10:00Z") };

    failIfCalled();
    const trustedRes = await handlePostFind(
      findRequest(uuid(), fields({ h3: DIAMOND.h3, marker: "traffic-cone" })),
      deps,
    );
    expect(trustedRes.status).toBe(200);
    const trusted = FindResult.parse(await trustedRes.json());
    expect(classifyMock).not.toHaveBeenCalled();

    classifyMock.mockImplementation(async () => ({
      status: "classified",
      result: {
        object: "traffic cone",
        speciesId: "traffic-cone",
        family: cone.family,
        confidence: 0.9,
        evidence: "stub answer for a tapped marker",
        provider: "gemini",
        isScreen: false,
        contentFlag: "ok",
      },
    }));
    const classifiedRes = await handlePostFind(findRequest(uuid(), fields({ h3: DIAMOND.h3, marker: "unknown" })), deps);
    expect(classifiedRes.status).toBe(200);
    const classified = FindResult.parse(await classifiedRes.json());
    expect(classifyMock).toHaveBeenCalledTimes(1);

    expect(trusted.status).toBe("local");
    expect(classified.status).toBe("local");
    const economy = (r: FindResult) => {
      const { tier, loot, waypoints, xpGained, totalXp, placeLore, stamp } = r.local!;
      return { tier, loot, waypoints, xpGained, totalXp, placeLore, place: stamp.place };
    };
    expect(economy(trusted)).toEqual(economy(classified));
    expect(trusted.local?.loot.some((item) => item.kind === "badge")).toBe(true);
    expect(trusted.local?.placeLore).toBe(facts[0]!.text);
  });
});

describe("A retried find never overwrites its first result (#175)", () => {
  const NOW = new Date("2026-11-28T14:10:00Z");

  function findRequest(deviceId: string, body: Fields): Request {
    const form = new FormData();
    form.set("clientId", body.clientId);
    form.set("h3", body.h3);
    form.set("takenAt", body.takenAt);
    form.set("simulated", String(body.simulated));
    form.set("marker", body.marker);
    form.set("snapshot", new Blob([SNAPSHOT], { type: "image/jpeg" }), "snapshot.jpg");
    return new Request(URL_FINDS, {
      method: "POST",
      headers: { "X-Device-Id": deviceId, "X-App-Secret": SECRET },
      body: form,
    });
  }

  async function retry(deviceId: string, body: Fields): Promise<Response> {
    return handlePostFind(findRequest(deviceId, body), { db, catalogue: await loadCatalogue(), now: () => NOW });
  }

  /** A find row as the first, still-running request leaves it: stored, but with no result yet. */
  async function seedUnfinished(
    deviceId: string,
    body: Fields,
    { ageMs, localId = null }: { ageMs: number; localId?: string | null },
  ): Promise<void> {
    const player = await getOrCreatePlayer(db, deviceId);
    await db.query(
      `insert into finds (player_id, client_id, h3, local_id, marker, simulated, taken_at, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        player.id,
        body.clientId,
        body.h3,
        localId,
        body.marker,
        body.simulated,
        body.takenAt,
        new Date(NOW.getTime() - ageMs).toISOString(),
      ],
    );
  }

  async function rowsOf(clientId: string) {
    const findRows = await db.query("select * from finds where client_id = $1", [clientId]);
    const lootRows = await db.query(
      "select l.* from loot l join finds f on f.id = l.find_id where f.client_id = $1 order by l.loot_id",
      [clientId],
    );
    return { findRows, lootRows };
  }

  test("Given a find whose clientId row exists with no result yet and is under 30 s old, when the same clientId is posted again, then it returns developing without classifying again", async () => {
    const deviceId = uuid();
    const body = fields();
    await seedUnfinished(deviceId, body, { ageMs: 5_000 });

    const res = await retry(deviceId, body);
    expect(res.status).toBe(200);
    expect(FindResult.parse(await res.json())).toEqual({ status: "developing" });

    const { findRows, lootRows } = await rowsOf(body.clientId);
    expect(findRows).toHaveLength(1);
    expect(findRows[0]).toMatchObject({ local_id: null, result: null });
    expect(lootRows).toHaveLength(0);
  });

  test("The duplicate check (same species, same hex, same player) never counts the find's own row: re-posting a stored clientId returns its original local result, and GET /api/me still lists the Local", async () => {
    const deviceId = uuid();
    const body = fields();
    await seedUnfinished(deviceId, body, { ageMs: 60_000, localId: "traffic-cone" });

    const res = await retry(deviceId, body);
    expect(res.status).toBe(200);
    const result = FindResult.parse(await res.json());
    expect(result.status).toBe("local");
    expect(result.local?.localId).toBe("traffic-cone");

    const profile = await profileOf(deviceId);
    expect(profile.locals.map((local) => local.localId)).toEqual(["traffic-cone"]);
  });

  test("Given a stored find that classified as local, when the same clientId is posted again after it finished, then the response equals the first one and no row changes", async () => {
    const deviceId = uuid();
    const body = fields();

    const first = FindResult.parse(await (await retry(deviceId, body)).json());
    expect(first.status).toBe("local");
    const before = await rowsOf(body.clientId);

    const res = await retry(deviceId, body);
    expect(res.status).toBe(200);
    expect(FindResult.parse(await res.json())).toEqual(first);
    expect(await rowsOf(body.clientId)).toEqual(before);
  });

  describe("Re-classifying a stale unfinished find never adds loot rows a second time (#198)", () => {
    test("Given a find row older than 30 s with no result but with loot rows already stored, when its clientId is posted again and classifies as local, then the loot rows for that find equal the returned local.loot, with no duplicates", async () => {
      const deviceId = uuid();
      const body = fields();

      const first = FindResult.parse(await (await retry(deviceId, body)).json());
      expect(first.status).toBe("local");
      expect(first.local?.loot.length).toBeGreaterThan(0);
      await db.query(
        "update finds set local_id = null, tier = null, xp = 0, result = null, created_at = $1 where client_id = $2",
        [new Date(NOW.getTime() - 60_000).toISOString(), body.clientId],
      );
      expect((await rowsOf(body.clientId)).lootRows).toHaveLength(first.local?.loot.length ?? -1);

      const res = await retry(deviceId, body);
      expect(res.status).toBe(200);
      const result = FindResult.parse(await res.json());
      expect(result.status).toBe("local");

      const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
      const { lootRows } = await rowsOf(body.clientId);
      const stored = (lootRows as { kind: string; loot_id: string; name: string; tier: string }[])
        .map((row) => ({ kind: row.kind, id: row.loot_id, name: row.name, tier: row.tier }))
        .sort(byId);
      const returned = (result.local?.loot ?? []).map(({ kind, id, name, tier }) => ({ kind, id, name, tier })).sort(byId);
      expect(stored).toEqual(returned);
    });
  });

  describe("A find's loot and its final result are written in one transaction (#249)", () => {
    const RESULT_UPDATE = /update\s+finds\s+set[\s\S]*\bresult\s*=/i;

    /** The server database, except that the statement storing a find's result fails, as a crash there would. */
    function crashingOnResult(inner: Db): Db {
      return {
        query: async <T,>(sql: string, params?: unknown[]) => {
          if (RESULT_UPDATE.test(sql)) throw new Error("crash before the result is stored");
          return inner.query<T>(sql, params);
        },
        exec: (sql: string) => inner.exec(sql),
        transaction: <T,>(fn: (tx: Db) => Promise<T>) => inner.transaction((tx) => fn(crashingOnResult(tx))),
        close: () => inner.close(),
      };
    }

    test("Given a failure between inserting the loot and updating the result, then neither the loot rows nor the result are stored", async () => {
      const deviceId = uuid();
      const body = fields();

      const outcome = await handlePostFind(findRequest(deviceId, body), {
        db: crashingOnResult(db),
        catalogue: await loadCatalogue(),
        now: () => NOW,
      }).then(
        (res) => res.status,
        () => "threw",
      );
      expect(outcome).not.toBe(200);

      const { findRows, lootRows } = await rowsOf(body.clientId);
      expect(lootRows).toHaveLength(0);
      for (const row of findRows) expect(row).toMatchObject({ result: null });
    });
  });

  describe("A retry of a find stored before the economy change returns its result (#267)", () => {
    const BADGE = { kind: "badge", id: "badge-traffic-cone", name: "Cone Badge", tier: "common" } as const;
    const OLD_LOCAL = {
      localId: "traffic-cone",
      kind: "species",
      name: "Conekin",
      tier: "common",
      stamp: { date: "2026-11-28", gridRef: "SK 35 87" },
    } as const;

    async function seedStored(deviceId: string, body: Fields, result: unknown): Promise<void> {
      await seedUnfinished(deviceId, body, { ageMs: 60_000, localId: "traffic-cone" });
      await db.query("update finds set result = $1 where client_id = $2", [JSON.stringify(result), body.clientId]);
    }

    test("Given a finds row whose stored result was written before #230 (its local.loot contains an item entry), when the same clientId is posted again to POST /api/finds, then the response is 200 with that find's result and the item left out of loot (not a 500)", async () => {
      const deviceId = uuid();
      const body = fields();
      const item = { kind: "item", id: "item-orange-scarf", name: "Orange Scarf", tier: "common" };
      await seedStored(deviceId, body, { status: "local", local: { ...OLD_LOCAL, loot: [BADGE, item] } });

      const res = await postFind(deviceId, body);
      expect(res.status).toBe(200);
      expect(FindResult.parse(await res.json())).toEqual({ status: "local", local: { ...OLD_LOCAL, loot: [BADGE] } });
    });

    test("A stored result that is genuinely malformed (not an old shape) still fails loudly, as it does now", async () => {
      const deviceId = uuid();
      const body = fields();
      await seedStored(deviceId, body, { status: "exploded", local: { ...OLD_LOCAL, loot: [BADGE] } });

      await expect(retry(deviceId, body)).rejects.toThrow();
    });
  });
});

describe("A find's stored result is real JSON, not a JSON string inside JSON (#391)", () => {
  const NOW = new Date("2026-11-28T14:10:00Z");

  /**
   * The PGlite database, with parameters bound the way postgres.js binds them on real Postgres: a parameter cast
   * to json or jsonb is always JSON-encoded, even when it is already a string (PGlite passes strings through).
   */
  function postgresJsBinding(inner: Db): Db {
    const encode = (sql: string, params: unknown[] = []): unknown[] => {
      const jsonParams = new Set([...sql.matchAll(/\$(\d+)\s*::\s*jsonb?\b/gi)].map((match) => Number(match[1]) - 1));
      return params.map((param, i) => (jsonParams.has(i) ? JSON.stringify(param) : param));
    };
    return {
      query: <T,>(sql: string, params?: unknown[]) => inner.query<T>(sql, encode(sql, params)),
      exec: (sql: string) => inner.exec(sql),
      transaction: <T,>(fn: (tx: Db) => Promise<T>) => inner.transaction((tx) => fn(postgresJsBinding(tx))),
      close: () => inner.close(),
    };
  }

  function findRequest(deviceId: string, body: Fields): Request {
    const form = new FormData();
    form.set("clientId", body.clientId);
    form.set("h3", body.h3);
    form.set("takenAt", body.takenAt);
    form.set("simulated", String(body.simulated));
    form.set("marker", body.marker);
    form.set("snapshot", new Blob([SNAPSHOT], { type: "image/jpeg" }), "snapshot.jpg");
    return new Request(URL_FINDS, { method: "POST", headers: { "X-Device-Id": deviceId, "X-App-Secret": SECRET }, body: form });
  }

  async function storedOf(clientId: string) {
    const [row] = await db.query<{ type: string | null; result: unknown }>(
      "select jsonb_typeof(result) as type, result from finds where client_id = $1",
      [clientId],
    );
    return row;
  }

  test("POST /api/finds stores finds.result as a JSON object (jsonb_typeof(result) = 'object'), tested on PGlite through the route", async () => {
    const body = fields();
    const res = await handlePostFind(findRequest(uuid(), body), {
      db: postgresJsBinding(db),
      catalogue: await loadCatalogue(),
      now: () => NOW,
    });
    expect(res.status).toBe(200);
    const result = FindResult.parse(await res.json());
    expect(result.status).toBe("local");

    const stored = await storedOf(body.clientId);
    expect(stored?.type).toBe("object");
    expect(stored?.result).toEqual(result);
  });

  test("Rows already stored as JSON strings still read back correctly through GET /api/me and a find retry (the existing code paths keep accepting both shapes)", async () => {
    const deviceId = uuid();
    const body = fields();
    const stored = {
      status: "local",
      local: {
        localId: "traffic-cone",
        kind: "species",
        name: "Conekin",
        tier: "common",
        stamp: { date: "2026-11-28", gridRef: "SK 35 87" },
        loot: [{ kind: "badge", id: "badge-traffic-cone", name: "Cone Badge", tier: "common" }],
        placeLore: "A cone has guarded this corner since the roadworks.",
      },
    } as const;
    const player = await getOrCreatePlayer(db, deviceId);
    await db.query(
      `insert into finds (player_id, client_id, h3, local_id, marker, simulated, taken_at, created_at, result)
       values ($1, $2, $3, $4, $5, $6, $7, $8, to_jsonb($9::text))`,
      [
        player.id,
        body.clientId,
        body.h3,
        "traffic-cone",
        body.marker,
        body.simulated,
        body.takenAt,
        new Date(NOW.getTime() - 60_000).toISOString(),
        JSON.stringify(stored),
      ],
    );
    expect((await storedOf(body.clientId))?.type).toBe("string");

    const res = await postFind(deviceId, body);
    expect(res.status).toBe(200);
    expect(FindResult.parse(await res.json())).toEqual(stored);

    const profile = await profileOf(deviceId);
    expect(profile.locals.map((local) => local.localId)).toEqual(["traffic-cone"]);
    expect(profile.locals[0]?.placeLore).toBe(stored.local.placeLore);
  });
});

describe("Meet a Local again: a repeat find pops out and counts (#308)", () => {
  const SAMPLE = HexInfoSample.parse(
    JSON.parse(readFileSync(path.join(process.cwd(), "fixtures/rarity/sample.v1.json"), "utf8")),
  );
  const FIRST_PLACE = SAMPLE.find((hex) => hex.h3 === "8919420c903ffff")!;
  const OTHER_PLACE = SAMPLE.find((hex) => hex.h3 === "8919420c907ffff")!;

  async function meet(deviceId: string, h3: string, seed: number): Promise<FindResult> {
    const form = new FormData();
    form.set("clientId", uuid());
    form.set("h3", h3);
    form.set("takenAt", TAKEN_AT);
    form.set("simulated", "true");
    form.set("marker", "traffic-cone");
    form.set("snapshot", new Blob([SNAPSHOT], { type: "image/jpeg" }), "snapshot.jpg");
    const req = new Request(URL_FINDS, {
      method: "POST",
      headers: { "X-Device-Id": deviceId, "X-App-Secret": SECRET },
      body: form,
    });
    const res = await handlePostFind(req, {
      db,
      catalogue: await loadCatalogue(),
      seed,
      now: () => new Date("2026-11-28T14:10:00Z"),
    });
    expect(res.status).toBe(200);
    return FindResult.parse(await res.json());
  }

  test("A repeat meeting drops no new badge and pays no Waypoints (SPEC → Rewards: Waypoints are for new Locals), and XP follows the existing repeat decay", async () => {
    expect(FIRST_PLACE.placeName).not.toBe(OTHER_PLACE.placeName);
    const progression = await loadProgression();
    const deviceId = uuid();

    const first = await meet(deviceId, FIRST_PLACE.h3, 7);
    expect(first.status).toBe("local");
    expect(first.local?.loot.some((item) => item.kind === "badge")).toBe(true);
    expect(first.local?.waypoints).toBeGreaterThan(0);
    const before = await profileOf(deviceId);

    const inAnotherPlace = await meet(deviceId, OTHER_PLACE.h3, 8);
    expect(inAnotherPlace.status).toBe("local");
    expect(inAnotherPlace.local?.loot).toEqual([]);
    expect(inAnotherPlace.local?.waypoints ?? 0).toBe(0);

    const inTheSameHex = await meet(deviceId, OTHER_PLACE.h3, 9);
    expect(inTheSameHex.status).toBe("local");
    expect(inTheSameHex.local?.loot).toEqual([]);
    expect(inTheSameHex.local?.waypoints ?? 0).toBe(0);
    const tier = inTheSameHex.local?.tier;
    expect(tier).toBeDefined();
    expect(inTheSameHex.local?.xpGained).toBe(
      xpFor({ progression, tier: tier!, isNewFamily: false, isNewArea: false, repeatsOfSpecies: 2 }),
    );

    const after = await profileOf(deviceId);
    expect(after.waypoints ?? 0).toBe(before.waypoints ?? 0);
    expect(after.loot).toEqual(before.loot);
    expect(after.xp).toBe(first.local!.xpGained! + inAnotherPlace.local!.xpGained! + inTheSameHex.local!.xpGained!);
  });
});
