import path from "node:path";
import { ESLint } from "eslint";
import { describe, expect, test } from "vitest";
import * as route from "@/app/api/ping/route";

const ROOT = path.resolve(import.meta.dirname, "../../../..");

const URL_PING = "http://127.0.0.1:3000/api/ping";

describe("/api/ping", () => {
  test('GET /api/ping returns 200 with exactly {"ok":"pong"}', async () => {
    const res = await route.GET(new Request(URL_PING));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('{"ok":"pong"}');
  });

  test("the response has Cache-Control: no-store, and the route is dynamic", async () => {
    const res = await route.GET(new Request(URL_PING));
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(route.dynamic).toBe("force-dynamic");
  });

  test("it needs no device id or secret, and POST /api/ping returns 405", async () => {
    const res = await route.GET(new Request(URL_PING, { headers: {} }));
    expect(res.status).toBe(200);

    const post = await route.POST(new Request(URL_PING, { method: "POST", body: "{}" }));
    expect(post.status).toBe(405);
    expect(post.headers.get("allow")).toBe("GET");
  });

  test("root lint has no warnings in src/app/api/ping/route.ts (#413)", async () => {
    const [result] = await new ESLint({ cwd: ROOT }).lintFiles(["src/app/api/ping/route.ts"]);
    expect(result!.messages.map((m) => `${m.line}:${m.column} ${m.ruleId}: ${m.message}`)).toEqual([]);
  }, 60_000); // A cold ESLint start (config, plugins, TS parser) can take 9-30 s, as in eslint-rules/server-boundary.test.ts.
});
