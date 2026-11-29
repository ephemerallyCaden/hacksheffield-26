import { describe, expect, test } from "vitest";
import { isDemoMode, loadEnv } from "@/server/env";

const LOOPBACK = { __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000" };

describe("loadEnv", () => {
  test("DEMO_MODE=fixtures on a 127.0.0.1 bind turns demo mode on", () => {
    expect(isDemoMode({ ...LOOPBACK, DEMO_MODE: "fixtures" })).toBe(true);
  });

  test("DEMO_MODE unset or empty leaves demo mode off on any bind", () => {
    expect(isDemoMode({ __NEXT_PRIVATE_ORIGIN: "http://localhost:3000" })).toBe(false);
    expect(isDemoMode({ DEMO_MODE: "" })).toBe(false);
  });

  test("refuses to start with DEMO_MODE set on an all-interfaces bind", () => {
    expect(() => loadEnv({ DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://localhost:3000" })).toThrow(
      /Refusing to start: DEMO_MODE=fixtures needs the server bound to 127\.0\.0\.1, but it is bound to localhost/,
    );
  });

  test("refuses to start with DEMO_MODE set when the bind is unknown", () => {
    expect(() => loadEnv({ DEMO_MODE: "fixtures" })).toThrow(/bound to an unknown host/);
  });

  test("rejects an unknown DEMO_MODE value without echoing any value", () => {
    expect(() => loadEnv({ ...LOOPBACK, DEMO_MODE: "live", AUTH0_CLIENT_SECRET: "not-a-real-key" })).toThrow(
      "Invalid environment: DEMO_MODE. See .env.example.",
    );
  });

  test("Given NODE_ENV=production and DEMO_MODE=fixtures on a 127.0.0.1 bind, loadEnv throws Refusing to start without echoing any value", () => {
    const env = { ...LOOPBACK, NODE_ENV: "production", DEMO_MODE: "fixtures", AUTH0_CLIENT_SECRET: "not-a-real-key" };
    expect(() => loadEnv(env)).toThrow(/Refusing to start: DEMO_MODE is not allowed in production/);
    expect(() => loadEnv(env)).not.toThrow(/not-a-real-key/);
  });

  test("Given NODE_ENV development, test or unset, DEMO_MODE=fixtures on a 127.0.0.1 bind still turns demo mode on", () => {
    for (const NODE_ENV of ["development", "test", undefined]) {
      expect(isDemoMode({ ...LOOPBACK, NODE_ENV, DEMO_MODE: "fixtures" })).toBe(true);
    }
  });

  test("Given NODE_ENV=production and no DEMO_MODE, loadEnv succeeds", () => {
    expect(isDemoMode({ ...LOOPBACK, NODE_ENV: "production" })).toBe(false);
  });
});
