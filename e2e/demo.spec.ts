import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { FindRequest } from "../contracts/find-request";
import { FindResult } from "../contracts/find-result";
import { PlayerProfile } from "../contracts/player-profile";

// The server half of the phase-1 demo path (SPEC.md → Build phases), run by `gate.sh --demo` with
// DEMO_MODE=fixtures on 127.0.0.1: Interact on the cone posts a find, then the collection shows its Local (#47).
// playwright.config.ts sends the test-only X-App-Secret on every request.

const DEVICE_ID = "5b0e3c2a-7f41-4d8e-a6b9-2c4d6e8f0a1b";
const CONE = FindRequest.parse(
  JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "fixtures", "find-request", "cone.v1.json"), "utf8")),
);
/** Stand-in AR-view grab, as in the route's tests: under DEMO_MODE=fixtures identify keys off the marker. */
const SNAPSHOT = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x18, 0xff, 0xd9]);

async function postCone(request: APIRequestContext): Promise<FindResult> {
  const res = await request.post("/api/finds", {
    headers: { "X-Device-Id": DEVICE_ID },
    multipart: {
      clientId: CONE.clientId,
      h3: CONE.h3,
      takenAt: CONE.takenAt,
      simulated: String(CONE.simulated),
      marker: CONE.marker,
      snapshot: { name: "snapshot.jpg", mimeType: "image/jpeg", buffer: SNAPSHOT },
    },
  });
  expect(res.status(), await res.text()).toBe(200);
  return FindResult.parse(await res.json());
}

async function profile(request: APIRequestContext): Promise<PlayerProfile> {
  const res = await request.get("/api/me", { headers: { "X-Device-Id": DEVICE_ID } });
  expect(res.status(), await res.text()).toBe(200);
  return PlayerProfile.parse(await res.json());
}

test("demo path: Interact on the cone posts a find, and its Local and loot land in the collection", async ({ request }) => {
  const first = await test.step("POST /api/finds with the cone snapshot returns status local with loot", async () => {
    const result = await postCone(request);
    expect(result).toMatchObject({ status: "local", local: { localId: "traffic-cone" } });
    expect(result.local?.loot.length).toBeGreaterThan(0);
    return result;
  });

  await test.step("GET /api/me for the same device lists the cone's Local", async () => {
    expect((await profile(request)).locals.map((local) => local.localId)).toEqual(["traffic-cone"]);
  });

  await test.step("posting the same clientId again returns the same result, and /api/me still lists one find", async () => {
    expect(await postCone(request)).toEqual(first);
    const me = await profile(request);
    expect(me.locals.map((local) => local.localId)).toEqual(["traffic-cone"]);
    expect(me.loot).toHaveLength(first.local?.loot.length ?? -1);
  });
});
