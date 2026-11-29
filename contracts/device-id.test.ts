import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { isDeviceId } from "./device-id";

const ROOT = path.join(import.meta.dirname, "..");

function source(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

describe("one shared X-Device-Id check", () => {
  test("The UUID check is exported from contracts/ (or the stack's equivalent) with a test", () => {
    for (const id of [
      "123e4567-e89b-42d3-a456-426614174000",
      "123E4567-E89B-42D3-A456-426614174000",
      "00000000-0000-0000-0000-000000000000",
    ]) {
      expect(isDeviceId(id), id).toBe(true);
    }
    for (const id of [
      "",
      "not-a-uuid",
      "123e4567e89b42d3a456426614174000",
      "123e4567-e89b-42d3-a456-42661417400",
      "123e4567-e89b-42d3-a456-4266141740000",
      "g23e4567-e89b-42d3-a456-426614174000",
      " 123e4567-e89b-42d3-a456-426614174000",
    ]) {
      expect(isDeviceId(id), JSON.stringify(id)).toBe(false);
    }
  });

  test("Both the server and mobile use it", () => {
    for (const file of ["src/server/player.ts", "mobile/src/identity.ts"]) {
      const text = source(file);
      expect(text, `${file} imports isDeviceId from contracts/device-id`).toMatch(
        /import\s*\{[^}]*\bisDeviceId\b[^}]*\}\s*from\s*"[^"]*contracts\/device-id"/,
      );
      expect(text, `${file} defines no UUID regex of its own`).not.toMatch(/\[0-9a-f\]\{8\}/i);
    }
  });
});
