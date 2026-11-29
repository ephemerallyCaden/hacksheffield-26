import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { GeminiInteraction } from "../../contracts/ai-response";
import { FindResult } from "../../contracts/find-result";
import { HexInfoSample } from "../../contracts/hex-info";
import { classifySnapshot, type ProviderCall } from "@/server/ai/classify";
import { parseCatalogue } from "@/server/catalogue";
import { createMemoryDb, migrate, type Db } from "@/server/db";
import { handlePostFind } from "@/server/finds";

const ROOT = path.join(import.meta.dirname, "..", "..");
const read = (relativePath: string): unknown => JSON.parse(readFileSync(path.join(ROOT, relativePath), "utf8"));
const catalogue = parseCatalogue(read("catalogue/locals.v1.json"));
const hexes = HexInfoSample.parse(read("fixtures/rarity/sample.v1.json"));

// The Diamond's hex, where the demo table is, and Chapel Heights, a hidden gem nobody has written about (#73).
const DIAMOND = hexes.find((hex) => hex.h3 === "8919420cbb7ffff")!;
const UNWRITTEN = hexes.find((hex) => hex.h3 === "8919420cb03ffff")!;
const ALL_FACTS = hexes.flatMap((hex) => (hex.placeFacts ?? []).map((fact) => fact.text));
const NOBODY = "Nobody has written about this place yet.";

const SECRET = "test-shared-secret";
const DEMO = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000" };
const snapshot = { base64: "AAAA", mimeType: "image/jpeg" as const };
const SNAPSHOT = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x18, 0xff, 0xd9]);
const recordedLore = (): string =>
  JSON.parse(GeminiInteraction.parse(read("fixtures/ai/gemini/traffic-cone-place-lore.json")).output_text).placeLore;

/** A Gemini provider that keeps the text it was sent and answers with a recorded response. */
function recording(fixture: string): { call: ProviderCall; sent: () => string } {
  const texts: string[] = [];
  return {
    call: async (params) => {
      texts.push(JSON.stringify(params));
      return read(fixture);
    },
    sent: () => texts.join("\n"),
  };
}

let db: Db;
let snapshotDir: string;
let sequence = 0;

beforeAll(async () => {
  db = await createMemoryDb();
  await migrate(db);
  snapshotDir = mkdtempSync(path.join(tmpdir(), "place-lore-"));
}, 30_000);

afterAll(async () => {
  await db.close();
  rmSync(snapshotDir, { recursive: true, force: true });
});

async function find(h3: string) {
  const id = (++sequence).toString(16).padStart(12, "0");
  const form = new FormData();
  form.set("clientId", `00000000-0000-4000-8000-${id}`);
  form.set("h3", h3);
  form.set("takenAt", "2026-11-29T10:00:00Z");
  form.set("simulated", "true");
  form.set("marker", "traffic-cone");
  form.set("snapshot", new Blob([SNAPSHOT], { type: "image/jpeg" }), "snapshot.jpg");
  const req = new Request("http://127.0.0.1:3000/api/finds", {
    method: "POST",
    headers: { "X-Device-Id": `10000000-0000-4000-8000-${id}`, "X-App-Secret": SECRET },
    body: form,
  });
  const env = { ...DEMO, APP_SHARED_SECRET: SECRET, SNAPSHOT_DIR: snapshotDir };
  return FindResult.parse(await (await handlePostFind(req, { db, catalogue, env })).json());
}

describe("place lore (#72)", () => {
  test("Given a hex with place facts and DEMO_MODE=fixtures, classifySnapshot returns a placeLore (≤ 20 words), and the request to the model contains those facts and no others", async () => {
    const facts = DIAMOND.placeFacts!;
    const demo = await classifySnapshot(snapshot, { catalogue, marker: { label: "traffic-cone" }, env: DEMO, placeFacts: facts });
    expect(demo.status).toBe("classified");
    const lore = demo.status === "classified" ? demo.result.placeLore : undefined;
    expect(lore).toBeTruthy();
    expect(lore!.trim().split(/\s+/).length).toBeLessThanOrEqual(20);

    const gemini = recording("fixtures/ai/gemini/traffic-cone-place-lore.json");
    const live = await classifySnapshot(snapshot, {
      catalogue,
      marker: { label: "traffic-cone" },
      env: {},
      placeFacts: facts,
      providers: { gemini: gemini.call, groq: async () => { throw new Error("not called"); } },
    });
    expect(live.status === "classified" ? live.result.placeLore : undefined).toBeTruthy();
    for (const fact of facts) expect(gemini.sent()).toContain(JSON.stringify(fact.text).slice(1, -1));
    for (const other of ALL_FACTS.filter((text) => !facts.some((fact) => fact.text === text))) {
      expect(gemini.sent()).not.toContain(JSON.stringify(other).slice(1, -1));
    }
  });

  test('Given a hex with no facts, the find\'s placeLore is "Nobody has written about this place yet." and no facts are sent to the model', async () => {
    expect(UNWRITTEN.placeFacts ?? []).toHaveLength(0);
    const result = await find(UNWRITTEN.h3);
    expect(result.status).toBe("local");
    expect(result.local?.placeLore).toBe(NOBODY);

    const gemini = recording("fixtures/ai/gemini/traffic-cone.json");
    await classifySnapshot(snapshot, {
      catalogue,
      marker: { label: "traffic-cone" },
      env: {},
      placeFacts: [],
      providers: { gemini: gemini.call, groq: async () => { throw new Error("not called"); } },
    });
    expect(gemini.sent()).not.toMatch(/placeLore|Place facts/);
    for (const text of ALL_FACTS) expect(gemini.sent()).not.toContain(JSON.stringify(text).slice(1, -1));
  });

  test("POST /api/finds returns placeLore on a new Local", async () => {
    const result = await find(DIAMOND.h3);
    expect(result.status).toBe("local");
    expect(result.local?.placeLore).toBe(recordedLore());
  });
});
