import { readFileSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";
import { loadEnv } from "@/server/env";
import { requirePlayer } from "@/server/player";

const DEVICE_ID = "3f2b8c1e-9d4a-4b7e-8a6f-1c2d3e4f5a6b";
const SECRET = "test-shared-secret-value-1234";
const ENV = { APP_SHARED_SECRET: SECRET };

function request(headers: Record<string, string>): Request {
  return new Request("http://127.0.0.1:3000/api/test", { method: "POST", headers });
}

/** Captures every console line written while `run` executes. */
function captureLogs(run: () => unknown): { result: unknown; logs: string } {
  const lines: string[] = [];
  const methods = ["log", "info", "warn", "error", "debug"] as const;
  for (const method of methods) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      lines.push(args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg) ?? String(arg))).join(" "));
    });
  }
  const result = run();
  return { result, logs: lines.join("\n") };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("requirePlayer", () => {
  test("a request with no X-Device-Id header, or one that isn't a UUID, gets a 401 whose JSON body names the header", async () => {
    const cases: Record<string, string>[] = [{}, { "X-Device-Id": "not-a-uuid" }, { "X-Device-Id": "" }];
    for (const headers of cases) {
      const result = requirePlayer(request(headers), { env: ENV });
      expect(result).toBeInstanceOf(Response);
      const response = result as Response;
      expect(response.status).toBe(401);
      const body: unknown = await response.json();
      expect(JSON.stringify(body)).toMatch(/X-Device-Id/i);
    }
  });

  test("a valid X-Device-Id returns { deviceId }", () => {
    expect(requirePlayer(request({ "X-Device-Id": DEVICE_ID }), { env: ENV })).toEqual({ deviceId: DEVICE_ID });
  });

  test("a write with a missing or wrong X-App-Secret gets a 401, and the secret appears in neither the body nor any log line", async () => {
    const wrong = "wrong-secret-guess-5678";
    const cases: Record<string, string>[] = [
      { "X-Device-Id": DEVICE_ID },
      { "X-Device-Id": DEVICE_ID, "X-App-Secret": wrong },
      { "X-Device-Id": DEVICE_ID, "X-App-Secret": SECRET.slice(0, -1) },
    ];
    for (const headers of cases) {
      const { result, logs } = captureLogs(() => requirePlayer(request(headers), { write: true, env: ENV }));
      expect(result).toBeInstanceOf(Response);
      const response = result as Response;
      expect(response.status).toBe(401);
      const body = await response.text();
      expect(body).not.toContain(SECRET);
      expect(body).not.toContain(wrong);
      expect(logs).not.toContain(SECRET);
      expect(logs).not.toContain(wrong);
      vi.restoreAllMocks();
    }
  });

  test("a write with the matching X-App-Secret returns { deviceId }", () => {
    const result = requirePlayer(request({ "X-Device-Id": DEVICE_ID, "X-App-Secret": SECRET }), {
      write: true,
      env: ENV,
    });
    expect(result).toEqual({ deviceId: DEVICE_ID });
  });

  test("with APP_SHARED_SECRET unset, every write call gets a 401", () => {
    for (const env of [{}, { APP_SHARED_SECRET: "" }]) {
      for (const secret of [undefined, "", "anything"]) {
        const headers: Record<string, string> = { "X-Device-Id": DEVICE_ID };
        if (secret !== undefined) headers["X-App-Secret"] = secret;
        const result = requirePlayer(request(headers), { write: true, env });
        expect(result).toBeInstanceOf(Response);
        expect((result as Response).status).toBe(401);
      }
    }
  });

  test(".env.example has an APP_SHARED_SECRET= placeholder line, and src/server/env.ts reads it", () => {
    const example = readFileSync(new URL("../../.env.example", import.meta.url), "utf8");
    expect(example).toMatch(/^APP_SHARED_SECRET=\s*$/m);
    const env: Record<string, unknown> = loadEnv({ APP_SHARED_SECRET: SECRET });
    expect(env.APP_SHARED_SECRET).toBe(SECRET);
  });
});
