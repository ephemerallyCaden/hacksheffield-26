import { describe, expect, test } from "vitest";
import * as route from "@/app/api/ping/route";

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
});
