import { readFileSync } from "node:fs";
import { afterEach, describe, expect, test } from "vitest";
import { PlayerProfile } from "../../../../contracts/player-profile";
import * as route from "@/app/api/me/route";
import { parseCatalogue } from "@/server/catalogue";
import { createMemoryDb, getOrCreatePlayer, migrate, type Db } from "@/server/db";
import { handleGetMe } from "@/server/profile";

const URL_ME = "http://127.0.0.1:3000/api/me";
const DEVICE_ID = "3f2b8c1e-9d4a-4b7e-8a6f-1c2d3e4f5a6b";
const CATALOGUE = parseCatalogue(
  JSON.parse(readFileSync(new URL("../../../../fixtures/local-catalogue/demo.v1.json", import.meta.url), "utf8")),
);

const opened: Db[] = [];

afterEach(async () => {
  await Promise.all(opened.splice(0).map((db) => db.close()));
});

async function seedFind(
  db: Db,
  playerId: string,
  find: { clientId: string; h3: string; localId: string; takenAt: string },
  loot: { kind: "badge" | "item"; lootId: string; name: string }[],
): Promise<void> {
  const [row] = await db.query<{ id: string }>(
    "insert into finds (player_id, client_id, h3, local_id, taken_at) values ($1, $2, $3, $4, $5) returning id",
    [playerId, find.clientId, find.h3, find.localId, find.takenAt],
  );
  for (const item of loot) {
    await db.query("insert into loot (player_id, find_id, kind, loot_id, name) values ($1, $2, $3, $4, $5)", [
      playerId,
      row.id,
      item.kind,
      item.lootId,
      item.name,
    ]);
  }
}

describe("GET /api/me", () => {
  test("Given no X-Device-Id header, when GET /api/me is called, then it returns 401", async () => {
    const res = await route.GET(new Request(URL_ME));
    expect(res.status).toBe(401);
  });

  test("Given a player with 2 finds, then it returns a PlayerProfile listing both Locals and their loot, and the response validates against the contract", async () => {
    const db = await createMemoryDb();
    opened.push(db);
    await migrate(db);
    const player = await getOrCreatePlayer(db, DEVICE_ID);

    await seedFind(
      db,
      player.id,
      {
        clientId: "6f1c2a3e-1b2c-4d5e-8f90-1234567890ab",
        h3: "89195da49b7ffff",
        localId: "traffic-cone",
        takenAt: "2026-11-28T10:00:00Z",
      },
      [
        { kind: "badge", lootId: "street-furniture-badge", name: "Kerbkin Badge" },
        { kind: "item", lootId: "hi-vis-sash", name: "Hi-Vis Sash" },
      ],
    );
    await seedFind(
      db,
      player.id,
      {
        clientId: "7a2d3b4f-2c3d-4e5f-9a01-234567890abc",
        h3: "89195da49a3ffff",
        localId: "rubber-duck",
        takenAt: "2026-11-28T11:00:00Z",
      },
      [
        { kind: "badge", lootId: "oddity-badge", name: "Oddling Badge" },
        { kind: "item", lootId: "lost-button", name: "Lost Button" },
      ],
    );

    const res = await handleGetMe(new Request(URL_ME, { headers: { "X-Device-Id": DEVICE_ID } }), {
      db,
      catalogue: CATALOGUE,
    });
    expect(res.status).toBe(200);

    const body: unknown = await res.json();
    expect(PlayerProfile.safeParse(body).error).toBeUndefined();
    const profile = PlayerProfile.parse(body);

    expect(profile.locals.map((local) => local.localId).sort()).toEqual(["rubber-duck", "traffic-cone"]);
    const cone = profile.locals.find((local) => local.localId === "traffic-cone");
    expect(cone).toMatchObject({ name: "Conekin", family: "street-furniture" });
    const duck = profile.locals.find((local) => local.localId === "rubber-duck");
    expect(duck).toMatchObject({ name: "Quackle", family: "oddity" });

    expect(profile.loot.map((item) => `${item.kind}:${item.id}`).sort()).toEqual([
      "badge:oddity-badge",
      "badge:street-furniture-badge",
      "item:hi-vis-sash",
      "item:lost-button",
    ]);
  });
});
