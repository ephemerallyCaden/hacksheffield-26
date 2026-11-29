import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import economy from "../../../catalogue/economy.v1.json";
import { Leaderboard } from "../../../contracts/leaderboard";
import type { PlayerProfile } from "../../../contracts/player-profile";
import leaderboardJson from "../../../fixtures/leaderboard/demo.v1.json";
import samJson from "../../../fixtures/public-profile/539cc336-e2be-4e81-a70c-f0a9eeb45a4d.v1.json";
import moJson from "../../../fixtures/public-profile/caf89017-d083-48b0-8031-405e1839499f.v1.json";
import type { ApiClient } from "../api/client";
import { loadProfile } from "../api/profile-cache";
import type { Equipped } from "../api/shop";
import { avatarCells, avatarFor, avatarZoom, type AvatarSpec } from "./avatar";
import { initialLeaderboard, leaderboardReducer, openLeaderboard, refreshLeaderboard, type LeaderboardCache, type LeaderboardRow, type LeaderboardState } from "./leaderboard";
import { initialPlayer, loadPlayer, playerReducer, type PlayerState, type PlayerView } from "./player";

const BOARD = Leaderboard.parse(leaderboardJson);
/** Sharrow Vale Sam, fourth by XP: the player using this phone. */
const ME = BOARD.entries[3]!.playerId;
/** Meersbrook Mo, someone else. */
const MO = moJson.playerId;
/** The seeded players' public ids (`npm run db:seed-demo`), as the demo leaderboard lists them. */
const SEEDED = BOARD.entries.map((entry) => entry.playerId);
/** 30 players' public ids. */
const THIRTY = Array.from({ length: 30 }, (_, i) => `0e7a1c42-5b9d-4f3e-8a6c-${String(i + 1).padStart(12, "0")}`);
/** Each catalogue cosmetic's slot. */
const SLOT = new Map(economy.cosmetics.map((cosmetic) => [cosmetic.id, cosmetic.slot]));

/** A client whose `fetch` answers each path in `routes` with its JSON body, and anything else with a 404. */
function clientServing(routes: Record<string, unknown>): ApiClient {
  const backing = new Map([["locals.deviceId", "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f"]]);
  const fetch = async (url: string) => {
    const { pathname } = new URL(url);
    return Object.hasOwn(routes, pathname) ? Response.json(routes[pathname]) : Response.json({ error: "not found" }, { status: 404 });
  };
  return {
    baseUrl: "http://127.0.0.1:3000",
    fetch: fetch as unknown as typeof globalThis.fetch,
    store: {
      getItem: async (key) => backing.get(key) ?? null,
      setItem: async (key, value) => {
        backing.set(key, value);
      },
    },
  };
}

/** The phone's player as `GET /api/me` returns them, wearing `equipped` (or with no `equipped` at all). */
function me(equipped?: Equipped): PlayerProfile {
  return { id: ME, displayName: "Sharrow Vale Sam", locals: [], loot: [], ...(equipped && { equipped }) };
}

function rowsOf(state: LeaderboardState): LeaderboardRow[] {
  expect(state.status).toBe("ready");
  return state.status === "ready" ? state.rows : [];
}

function viewOf(state: PlayerState): PlayerView {
  expect(state.status).toBe("ready");
  if (state.status !== "ready") throw new Error(`not ready: ${state.status}`);
  return state.player;
}

const looks = (ids: readonly string[]) => new Set(ids.map((id) => JSON.stringify(avatarFor(id))));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("leaderboard avatars (#439)", () => {
  it("each leaderboard row and the player's profile header shows the player's bust avatar", async () => {
    const rows = rowsOf(leaderboardReducer(initialLeaderboard, { type: "loaded", board: { kind: "leaderboard", entries: BOARD.entries }, me: null }));
    expect(rows.map((row) => row.avatar)).toEqual(BOARD.entries.map((entry) => avatarFor(entry.playerId)));

    const player = viewOf(playerReducer(initialPlayer, await loadPlayer(clientServing({ [`/api/players/${MO}`]: moJson }), MO)));
    expect(player.avatar).toEqual(avatarFor(MO));

    // Each is drawn as it is: the bust, then each cosmetic over it.
    for (const avatar of [...rows.map((row) => row.avatar), player.avatar]) expect(avatarCells(avatar)).toHaveLength(1 + avatar.cosmetics.length);
  });

  it("is drawn sharp at its size: each art pixel a whole number of device pixels (nearest-neighbour, whole-pixel zoom)", () => {
    const artPixels = new Set<number>();
    for (const ratio of [1, 1.5, 2, 2.625, 3, 3.5, 4]) {
      for (const requested of [48, 96]) {
        const { zoom, size } = avatarZoom(requested, ratio);
        expect(Number.isInteger(zoom) && zoom >= 1).toBe(true);
        const devicePixels = size * ratio;
        expect(Math.abs(devicePixels - Math.round(devicePixels))).toBeLessThan(1e-9);
        expect(Math.round(devicePixels) % zoom).toBe(0);
        artPixels.add(Math.round(devicePixels) / zoom);
        if (zoom > 1) expect(size).toBeLessThanOrEqual(requested);
      }
    }
    // The same bust at every density, only zoomed.
    expect(artPixels.size).toBe(1);
  });

  it("picks the same look for the same playerId every time, from the id alone", () => {
    const ids = [...THIRTY, ...SEEDED];
    const first = new Map(ids.map((id) => [id, avatarFor(id)]));
    // Asked again, in the other order: the same look for each.
    for (const id of [...ids].reverse()) expect(avatarFor(id)).toEqual(first.get(id));
  });

  it("every look is a valid spec: a colourway with art and zero to two of the demo hats, hoods and brooches, one per slot", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const id of [...THIRTY, ...SEEDED]) {
      const look: AvatarSpec = avatarFor(id);
      expect(look.cosmetics.length).toBeLessThanOrEqual(2);
      const slots = look.cosmetics.map((cosmetic) => SLOT.get(cosmetic));
      for (const slot of slots) expect(["hat", "accessory"]).toContain(slot);
      expect(new Set(slots).size).toBe(slots.length);
      expect(avatarCells(look)).toHaveLength(1 + look.cosmetics.length);
    }
    expect(warn).not.toHaveBeenCalled();
  });

  it("30 ids give at least 8 distinct looks, and the seeded players show a visible spread", () => {
    expect(looks(THIRTY).size).toBeGreaterThanOrEqual(8);
    expect(looks(SEEDED).size).toBe(SEEDED.length);
    expect(new Set(SEEDED.map((id) => avatarFor(id).colourway)).size).toBeGreaterThanOrEqual(5);
    expect(SEEDED.some((id) => avatarFor(id).cosmetics.length === 2)).toBe(true);
  });

  it("the pure look function has no react-native import, so it runs under Node", () => {
    const source = readFileSync(new URL("./avatar.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/["']react-native["']/);
  });

  it("the current player's row and profile wear their own equipped cosmetics, falling back to their playerId look", async () => {
    for (const method of ["log", "warn"] as const) vi.spyOn(console, method).mockImplementation(() => {});
    const equipped: Equipped = { hat: "gargoyle-hood", outfit: "diamond-lab-coat", accessory: "pressed-fern-brooch" };
    const dressed = { colourway: avatarFor(ME).colourway, cosmetics: ["diamond-lab-coat", "gargoyle-hood", "pressed-fern-brooch"].sort() };
    const sorted = ({ colourway, cosmetics }: AvatarSpec) => ({ colourway, cosmetics: [...cosmetics].sort() });

    for (const [profile, expected] of [
      [me(equipped), dressed],
      [me(), sorted(avatarFor(ME))],
    ] as const) {
      const client = clientServing({ "/api/me": profile, "/api/leaderboard": BOARD, [`/api/players/${ME}`]: samJson });
      expect("profile" in (await loadProfile(client))).toBe(true);

      const cache: LeaderboardCache = { kept: null };
      const rows = rowsOf(leaderboardReducer(initialLeaderboard, await refreshLeaderboard(cache, client)));
      const you = rows.find((row) => row.you)!;
      expect(you.playerId).toBe(ME);
      expect(sorted(you.avatar)).toEqual(expected);
      for (const row of rows.filter((row) => !row.you)) expect(row.avatar).toEqual(avatarFor(row.playerId));
      // Back from a profile, the kept list still dresses them.
      expect(sorted(rowsOf(openLeaderboard(cache)).find((row) => row.you)!.avatar)).toEqual(expected);

      const player = viewOf(playerReducer(initialPlayer, await loadPlayer(client, ME)));
      expect(sorted(player.avatar)).toEqual(expected);
    }
  });

  it("an unknown variant falls back to the base bust and logs once (C2)", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const base = avatarCells({ colourway: "base", cosmetics: [] });
    expect(base).toHaveLength(1);

    expect(avatarCells({ colourway: "tartan", cosmetics: [] })).toEqual(base);
    expect(avatarCells({ colourway: "tartan", cosmetics: [] })).toEqual(base);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![0])).toMatch(/tartan/);

    expect(avatarCells({ colourway: avatarFor(MO).colourway, cosmetics: ["top-hat"] })).toEqual(base);
    expect(avatarCells({ colourway: avatarFor(MO).colourway, cosmetics: ["top-hat"] })).toEqual(base);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(String(warn.mock.calls[1]![0])).toMatch(/top-hat/);
  });
});
