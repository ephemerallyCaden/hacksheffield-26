import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { cellToChildren, cellToParent, gridDisk } from "h3-js";
import { afterEach, describe, expect, test, vi } from "vitest";
import { HexInfo } from "../../contracts/hex-info";
import { getHexInfo } from "@/server/hexes";

const CONTRACT_FIXTURE = "fixtures/hexinfo/sample.v1.json";
const RARITY_FIXTURE = "fixtures/rarity/sample.v1.json";
const DATA_FILE = "data/hexes.json";

const contractHex = HexInfo.parse(JSON.parse(readFileSync(path.join(process.cwd(), CONTRACT_FIXTURE), "utf8")));
const [dataCell, rarityCell, outsideCell] = gridDisk(contractHex.h3, 1).filter((cell) => cell !== contractHex.h3);

const dataHex: HexInfo = { ...contractHex, h3: dataCell, rarity: 12, tier: "common", placeName: "Weston Park", gem: false };
const rarityHex: HexInfo = { ...contractHex, h3: rarityCell, rarity: 95, placeName: "The Diamond", deadZoneHint: true };

const DEMO_ENV = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000" };

const roots: string[] = [];

function makeRoot(files: Record<string, unknown>): string {
  const root = mkdtempSync(path.join(tmpdir(), "hexes-test-"));
  roots.push(root);
  for (const [relative, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
    writeFileSync(path.join(root, relative), JSON.stringify(content));
  }
  return root;
}

function logLinesMentioning(spies: { mock: { calls: unknown[][] } }[], file: string): number {
  return spies.flatMap((spy) => spy.mock.calls).filter((args) => args.some((arg) => String(arg).includes(file))).length;
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("getHexInfo", () => {
  test("given a res-9 hex in the rarity data, getHexInfo(h3) returns its HexInfo", async () => {
    const root = makeRoot({ [DATA_FILE]: [contractHex, dataHex], [RARITY_FIXTURE]: [rarityHex] });
    expect(await getHexInfo(dataHex.h3, { env: {}, root })).toEqual(dataHex);
  });

  test("given a hex outside the data, it returns a default HexInfo (rarity 50, no placeName, not a gem, not a dead zone)", async () => {
    const root = makeRoot({ [DATA_FILE]: [contractHex, dataHex] });
    const info = await getHexInfo(outsideCell, { env: {}, root });
    expect(HexInfo.safeParse(info).success, "a valid HexInfo").toBe(true);
    expect(info).toMatchObject({ h3: outsideCell, rarity: 50, placeName: null, gem: false, deadZoneHint: false });
  });

  test("given DEMO_MODE=fixtures, or no data/hexes.json, it reads fixtures/rarity/sample.v1.json, falling back to the HexInfo contract fixture, and logs which file it used once", async () => {
    const spies = [vi.spyOn(console, "info"), vi.spyOn(console, "log"), vi.spyOn(console, "warn")].map((spy) =>
      spy.mockImplementation(() => {}),
    );

    const demoRoot = makeRoot({ [DATA_FILE]: [dataHex], [RARITY_FIXTURE]: [rarityHex], [CONTRACT_FIXTURE]: contractHex });
    expect(await getHexInfo(rarityHex.h3, { env: DEMO_ENV, root: demoRoot }), "DEMO_MODE reads the rarity fixture").toEqual(rarityHex);
    expect((await getHexInfo(dataHex.h3, { env: DEMO_ENV, root: demoRoot })).rarity, "DEMO_MODE ignores data/hexes.json").toBe(50);

    const noDataRoot = makeRoot({ [RARITY_FIXTURE]: [rarityHex], [CONTRACT_FIXTURE]: contractHex });
    expect(await getHexInfo(rarityHex.h3, { env: {}, root: noDataRoot }), "no data file reads the rarity fixture").toEqual(rarityHex);

    const contractOnlyRoot = makeRoot({ [CONTRACT_FIXTURE]: contractHex });
    expect(await getHexInfo(contractHex.h3, { env: DEMO_ENV, root: contractOnlyRoot }), "falls back to the contract fixture").toEqual(contractHex);
    await getHexInfo(contractHex.h3, { env: DEMO_ENV, root: contractOnlyRoot });

    expect(logLinesMentioning(spies, RARITY_FIXTURE), "one log line per root that used the rarity fixture").toBe(2);
    expect(logLinesMentioning(spies, CONTRACT_FIXTURE), "one log line for the contract fallback").toBe(1);
  });

  test("given a hex that isn't resolution 9, it throws", async () => {
    const root = makeRoot({ [DATA_FILE]: [contractHex] });
    await expect(getHexInfo(cellToParent(contractHex.h3, 8), { env: {}, root })).rejects.toThrow(/resolution/i);
    await expect(getHexInfo(cellToChildren(contractHex.h3, 10)[0], { env: {}, root })).rejects.toThrow(/resolution/i);
  });
});
