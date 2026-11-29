import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("declares Node types as a mobile dev dependency and locks the same version", () => {
  const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
  const lockfile = JSON.parse(readFileSync(new URL("../../package-lock.json", import.meta.url), "utf8"));
  const version = manifest.devDependencies["@types/node"];

  expect(version).toEqual(expect.any(String));
  expect(lockfile.packages[""].devDependencies["@types/node"]).toBe(version);
  expect(lockfile.packages["node_modules/@types/node"].version).toBe(version);
});

it("lets the mobile TypeScript configuration supply Node types to the marker tests", () => {
  const config = JSON.parse(readFileSync(new URL("../../tsconfig.json", import.meta.url), "utf8"));
  const markerTests = readFileSync(new URL("./markers.test.ts", import.meta.url), "utf8");

  expect(config.compilerOptions.types).toContain("node");
  expect(markerTests).not.toMatch(/^\/\/\/\s*<reference\s+types=["']node["']/m);
});
