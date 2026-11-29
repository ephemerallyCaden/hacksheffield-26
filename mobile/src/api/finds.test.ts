import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import missResult from "../../../fixtures/find-result/miss.v1.json";
import { FindRequest } from "../../../contracts/find-request";
import type { KeyValueStore } from "../identity";
import type { ApiClient } from "./client";
import { sendFind, type FindInput } from "./finds";

const BASE = "http://127.0.0.1:3000";
const DEVICE_ID = "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f";
const SECRET = "test-app-secret-9c41";

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function storeWithDevice(): KeyValueStore {
  const backing = new Map([["locals.deviceId", DEVICE_ID]]);
  return {
    getItem: async (key) => backing.get(key) ?? null,
    setItem: async (key, value) => {
      backing.set(key, value);
    },
  };
}

function clientWith(fetchFn: FetchFn) {
  const fetch = vi.fn(fetchFn);
  const client: ApiClient = { baseUrl: BASE, fetch: fetch as unknown as typeof globalThis.fetch, store: storeWithDevice() };
  return { client, fetch };
}

function answer(body: unknown, status = 200): FetchFn {
  return async () => Response.json(body, { status });
}

function input(overrides: Partial<FindInput> = {}): FindInput {
  return {
    clientId: "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c",
    snapshot: new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" }),
    marker: "traffic-cone",
    h3: "89195da49b7ffff",
    takenAt: "2026-11-28T14:05:00Z",
    simulated: true,
    ...overrides,
  };
}

const LOG_METHODS = ["log", "info", "warn", "error", "debug"] as const;
let spies: ReturnType<typeof vi.spyOn>[] = [];

function logged(): string {
  return spies.flatMap((spy) => spy.mock.calls.map((args: unknown[]) => args.map(String).join(" "))).join("\n");
}

beforeEach(() => {
  vi.stubEnv("EXPO_PUBLIC_APP_SECRET", SECRET);
  spies = LOG_METHODS.map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function sentForm(fetch: ReturnType<typeof vi.fn>, call: number) {
  const [url, init] = fetch.mock.calls[call] as [RequestInfo | URL, RequestInit];
  const request = new Request(url, init);
  // The mobile tsconfig types FormData as React Native's, which has no `get`; Vitest runs on Node's.
  const form = (await request.formData()) as unknown as { get(name: string): unknown };
  return { url: String(url), request, form };
}

describe("sendFind", () => {
  it("posts one multipart FindRequest to <base>/api/finds with the caller's clientId, the species id as marker and the X-Device-Id and X-App-Secret headers", async () => {
    const { client, fetch } = clientWith(answer({ status: "developing" }));

    await sendFind(input(), client);
    expect(fetch).toHaveBeenCalledTimes(1);
    const { url, request, form } = await sentForm(fetch, 0);
    expect(url).toBe(`${BASE}/api/finds`);
    expect(request.method).toBe("POST");
    expect(request.headers.get("X-Device-Id")).toBe(DEVICE_ID);
    expect(request.headers.get("X-App-Secret")).toBe(SECRET);
    expect(request.headers.get("Content-Type")).toMatch(/^multipart\/form-data; boundary=/);
    expect(form.get("snapshot")).toBeInstanceOf(Blob);
    expect((form.get("snapshot") as Blob).size).toBe(4);
    const fields = FindRequest.parse({
      clientId: form.get("clientId"),
      h3: form.get("h3"),
      takenAt: form.get("takenAt"),
      simulated: form.get("simulated") === "true",
      marker: form.get("marker"),
    });
    expect(fields).toMatchObject({
      clientId: "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c",
      h3: "89195da49b7ffff",
      takenAt: "2026-11-28T14:05:00Z",
      simulated: true,
      marker: "traffic-cone",
    });
    expect(form.get("simulated")).toBe("true");

    // A retry passes the same clientId and it is sent unchanged; a detected family "!" sends its family id (#310).
    await sendFind(input({ marker: "church-chapel" }), client);
    expect(fetch).toHaveBeenCalledTimes(2);
    const retry = await sentForm(fetch, 1);
    expect(retry.form.get("clientId")).toBe("3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c");
    expect(retry.form.get("marker")).toBe("church-chapel");
    expect(FindRequest.safeParse({ ...fields, marker: retry.form.get("marker") }).success).toBe(true);
    expect(FindRequest.safeParse({ ...fields, marker: "unknown" }).success).toBe(false);
  });

  it("maps local to popout, developing to developing and miss to its text screen", async () => {
    expect(await sendFind(input(), clientWith(answer(localCone)).client)).toEqual({
      screen: "popout",
      local: localCone.local,
    });
    expect(await sendFind(input(), clientWith(answer({ status: "developing" })).client)).toEqual({
      screen: "developing",
    });
    expect(await sendFind(input(), clientWith(answer(missResult)).client)).toEqual({
      screen: "miss",
      text: "Nothing stirs here… try something stranger.",
    });
  });

  it("returns offline (never a miss) and logs the cause on no answer within 20 s or a network error, and developing on a 5xx", async () => {
    vi.useFakeTimers();
    const hanging = clientWith((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("The operation was aborted", "AbortError")));
      });
    });
    let settled: unknown;
    const pending = sendFind(input(), hanging.client).then((screen) => (settled = screen));
    await vi.advanceTimersByTimeAsync(19_000);
    expect(settled).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1_000);
    await pending;
    expect(settled).toEqual({ screen: "offline" });
    expect(logged()).not.toBe("");
    vi.useRealTimers();

    spies.forEach((spy) => spy.mockClear());
    const offline = clientWith(async () => {
      throw new TypeError("Network request failed: ECONNREFUSED");
    });
    expect(await sendFind(input(), offline.client)).toEqual({ screen: "offline" });
    expect(logged()).toContain("ECONNREFUSED");

    spies.forEach((spy) => spy.mockClear());
    const down = clientWith(answer({ error: "boom" }, 503));
    expect(await sendFind(input(), down.client)).toEqual({ screen: "developing" });
    expect(logged()).toContain("503");
  });

  it("returns error on a 401 and logs \"rejected: check APP_SHARED_SECRET\" without the secret's value", async () => {
    const { client } = clientWith(answer({ error: "Missing or wrong X-App-Secret" }, 401));
    expect(await sendFind(input(), client)).toEqual({ screen: "error", reason: "rejected" });
    expect(logged()).toContain("rejected: check APP_SHARED_SECRET");
    expect(logged()).not.toContain(SECRET);
  });

  it("returns developing instead of throwing when the answer fails FindResult validation", async () => {
    const { client } = clientWith(answer({ status: "local" }));
    await expect(sendFind(input(), client)).resolves.toEqual({ screen: "developing" });
    const garbage = clientWith(async () => new Response("<html>not json</html>", { status: 200 }));
    await expect(sendFind(input(), garbage.client)).resolves.toEqual({ screen: "developing" });
  });

  it("returns error and logs the server's error text on a 400 or a 413, and developing on a 409", async () => {
    const bad = clientWith(answer({ error: "Invalid find fields: h3" }, 400));
    expect(await sendFind(input(), bad.client)).toEqual({ screen: "error", reason: "refused" });
    expect(logged()).toContain("Invalid find fields: h3");

    const tooBig = clientWith(answer({ error: "Snapshot is over 1 MB" }, 413));
    expect(await sendFind(input(), tooBig.client)).toEqual({ screen: "error", reason: "refused" });
    expect(logged()).toContain("Snapshot is over 1 MB");

    const conflict = clientWith(answer({ error: "clientId belongs to another find" }, 409));
    expect(await sendFind(input(), conflict.client)).toEqual({ screen: "developing" });
  });
});
