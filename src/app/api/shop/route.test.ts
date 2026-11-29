import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, test, vi } from "vitest";
import type { Cosmetic } from "../../../../contracts/cosmetic";
import type { District } from "../../../../contracts/district";
import * as route from "@/app/api/shop/route";
import { serverDb } from "@/server/db";

const URL_SHOP = "http://127.0.0.1:3000/api/shop";
const DEVICE_ID = "6c1e2a4b-3d5f-4a7e-8b9c-0d1e2f3a4b5c";

/** A res-9 cell in each demo district (design/map/DEMO-AREA.md): Weston Park Museum, and Sheffield Cathedral. */
const CELLS: Record<string, string> = {
  "8719420cbffffff": "8919420cb07ffff",
  "8719420c9ffffff": "8919420c973ffff",
};

const economy = JSON.parse(readFileSync(path.join(process.cwd(), "catalogue", "economy.v1.json"), "utf8")) as {
  districts: District[];
  cosmetics: Cosmetic[];
};

beforeAll(async () => {
  vi.stubEnv("DEMO_MODE", "fixtures");
  vi.stubEnv("__NEXT_PRIVATE_ORIGIN", "http://127.0.0.1:3000");
  vi.stubEnv("DATABASE_URL", "");
  await serverDb();
}, 30_000);

describe("GET /api/shop with the shipped shop content (#232)", () => {
  test("GET /api/shop?h3=<a cell in each demo district> returns that district and the cosmetics catalogue/economy.v1.json lists for it, none owned yet", async () => {
    for (const [district, cell] of Object.entries(CELLS)) {
      const sold = economy.cosmetics.filter((cosmetic) => cosmetic.district === district);
      expect(sold.length, `catalogue/economy.v1.json sells cosmetics in ${district}`).toBeGreaterThan(0);

      const res = await route.GET(new Request(`${URL_SHOP}?h3=${cell}`, { headers: { "X-Device-Id": DEVICE_ID } }));
      expect(res.status, `GET /api/shop?h3=${cell}`).toBe(200);
      const body = (await res.json()) as { district: unknown; cosmetics: unknown[] };
      expect(body.district).toEqual(economy.districts.find((candidate) => candidate.h3 === district));
      expect(body.cosmetics).toEqual(sold.map((cosmetic) => ({ ...cosmetic, owned: false })));
    }
  });
});
