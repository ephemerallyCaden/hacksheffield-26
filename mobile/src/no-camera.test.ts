import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import { CAMERA_PACKAGES, findCameraPackages } from "./no-camera";

const mobileDir = fileURLToPath(new URL("..", import.meta.url));
const lint = () => new ESLint({ cwd: mobileDir });

describe("mobile/ never imports a camera library (#48, AGENTS.md P2)", () => {
  it("errors naming AGENTS.md P2 and Viro's takeScreenshot when a file in mobile/src imports expo-camera, expo-image-picker or react-native-vision-camera", async () => {
    const eslint = lint();
    for (const pkg of CAMERA_PACKAGES) {
      const [result] = await eslint.lintText(`import * as Camera from "${pkg}";\nexport default Camera;\n`, {
        filePath: `${mobileDir}src/CameraProbe.tsx`,
      });
      const errors = result.messages.filter((m) => m.severity === 2);
      const banned = errors.find((m) => m.message.includes("P2") && m.message.includes("takeScreenshot"));
      expect(banned, `no lint error naming P2 and takeScreenshot for "${pkg}"`).toBeDefined();
      expect(banned?.message).toContain("AGENTS.md");
    }
  }, 60_000);

  it("names the package when mobile/package.json lists a camera library", () => {
    const manifest = {
      name: "locals-mobile",
      dependencies: { expo: "~58.1.0", "expo-camera": "58.0.1" },
      devDependencies: { "react-native-vision-camera": "4.7.0", typescript: "~6.0.3" },
    };
    expect(findCameraPackages(manifest).sort()).toEqual(["expo-camera", "react-native-vision-camera"]);
    expect(findCameraPackages({ name: "x", dependencies: { "@reactvision/react-viro": "3.3.0" } })).toEqual([]);
  });

  it("passes both checks on the current mobile/ code", async () => {
    const manifest = JSON.parse(readFileSync(`${mobileDir}package.json`, "utf8")) as Record<string, unknown>;
    const found = findCameraPackages(manifest);
    expect(found, `mobile/package.json lists camera libraries: ${found.join(", ")}`).toEqual([]);

    const results = await lint().lintFiles(["src"]);
    const errors = results.flatMap((r) =>
      r.messages.filter((m) => m.severity === 2).map((m) => `${r.filePath}:${m.line} ${m.message}`),
    );
    expect(errors).toEqual([]);
  }, 120_000);
});
