import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KeyValueStore, RandomBytes } from "./identity";

/** The server's `X-Device-Id` check, as in `src/server/player.ts`. */
const SERVER_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SECRET = "test-app-secret-7f3a";

function memoryStore(backing: Map<string, string>): KeyValueStore {
  return {
    getItem: async (key) => backing.get(key) ?? null,
    setItem: async (key, value) => {
      backing.set(key, value);
    },
  };
}

/** Deterministic "random" bytes; each call returns a different fixed sequence. */
function fixedRandom(): RandomBytes {
  let seed = 0;
  return (n) => {
    seed += 1;
    return Uint8Array.from({ length: n }, (_, i) => (i * 37 + seed * 101) & 0xff);
  };
}

/** Load a fresh copy of the module, as a new app process would. */
async function freshIdentity() {
  vi.resetModules();
  return import("./identity");
}

const LOG_METHODS = ["log", "info", "warn", "error", "debug"] as const;

function spyOnConsole() {
  return LOG_METHODS.map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
}

beforeEach(() => {
  vi.unstubAllEnvs();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("identity (#176)", () => {
  it("getDeviceId(store) creates a v4 UUID on first use and returns the same one on later calls and after a simulated restart, and the value passes the server's X-Device-Id UUID check", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const backing = new Map<string, string>();
    const random = fixedRandom();

    const first = await (await freshIdentity()).getDeviceId(memoryStore(backing), random);
    expect(first).toMatch(UUID_V4);
    expect(first).toMatch(SERVER_UUID);

    const again = await (await freshIdentity()).getDeviceId(memoryStore(backing), random);
    expect(again).toBe(first);

    const afterRestart = await (await freshIdentity()).getDeviceId(memoryStore(new Map(backing)), random);
    expect(afterRestart).toBe(first);

    const otherPhone = await (await freshIdentity()).getDeviceId(memoryStore(new Map()), random);
    expect(otherPhone).toMatch(UUID_V4);
    expect(otherPhone).not.toBe(first);
  });

  it("appSecret() reads EXPO_PUBLIC_APP_SECRET, and an unset value logs one warning and sends no X-App-Secret header", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    vi.stubEnv("EXPO_PUBLIC_APP_SECRET", SECRET);
    const withSecret = await freshIdentity();
    expect(withSecret.appSecret()).toBe(SECRET);
    const headers = await withSecret.identityHeaders(memoryStore(new Map()), fixedRandom());
    expect(headers["X-App-Secret"]).toBe(SECRET);
    expect(headers["X-Device-Id"]).toMatch(SERVER_UUID);
    expect(warn).not.toHaveBeenCalled();

    vi.unstubAllEnvs();
    delete process.env.EXPO_PUBLIC_APP_SECRET;
    const without = await freshIdentity();
    const store = memoryStore(new Map());
    const first = await without.identityHeaders(store, fixedRandom());
    const second = await without.identityHeaders(store, fixedRandom());
    expect(without.appSecret()).toBeUndefined();
    expect(first).not.toHaveProperty("X-App-Secret");
    expect(second).not.toHaveProperty("X-App-Secret");
    expect(first["X-Device-Id"]).toMatch(SERVER_UUID);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("neither the id nor the secret is ever logged", async () => {
    const spies = spyOnConsole();

    vi.stubEnv("EXPO_PUBLIC_APP_SECRET", SECRET);
    const withSecret = await freshIdentity();
    const store = memoryStore(new Map());
    const id = await withSecret.getDeviceId(store, fixedRandom());
    withSecret.appSecret();
    await withSecret.identityHeaders(store, fixedRandom());

    vi.unstubAllEnvs();
    delete process.env.EXPO_PUBLIC_APP_SECRET;
    const without = await freshIdentity();
    await without.identityHeaders(store, fixedRandom());
    without.appSecret();

    expect(id).toMatch(SERVER_UUID);
    const logged = spies.flatMap((s) => s.mock.calls.flat().map((arg) => String(arg))).join("\n");
    expect(logged).not.toContain(id);
    expect(logged).not.toContain(SECRET);
  });
});

describe("Debug device id (#455)", () => {
  it("the id is read from the same store the identity headers use, is never logged, and reading never makes one", async () => {
    const spies = spyOnConsole();
    const { identityHeaders, readDeviceId } = await freshIdentity();
    const empty = new Map<string, string>();
    expect(await readDeviceId(memoryStore(empty))).toBeNull();
    expect(empty.size).toBe(0);

    const store = memoryStore(new Map());
    const headers = await identityHeaders(store, fixedRandom());
    const id = await readDeviceId(store);

    expect(id).toBe(headers["X-Device-Id"]);
    const logged = spies.flatMap((s) => s.mock.calls.flat().map((arg) => String(arg))).join("\n");
    expect(logged).not.toContain(id);
  });

  it("the row shows the stored id, and a missing id shows \"not set yet\"", async () => {
    const { describeDeviceId } = await freshIdentity();
    const id = "3f2b8c1e-9a4d-4e7f-b2c6-5d8e1a0f7c39";
    expect(describeDeviceId(id)).toBe(id);
    expect(describeDeviceId(null)).toBe("not set yet");
  });
});
