import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import tokens from "../../../design/ui/tokens.json";
import { textStyle } from "./theme";

const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sha256 = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

describe("the UI font (#39)", () => {
  it("bundles every face tokens.json names, byte-identical to design/ui/fonts, and credits its OFL licence in ATTRIBUTION.md", () => {
    const files = Object.values(tokens.font.files);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(sha256(fromHere(`../../assets/fonts/${basename(file)}`))).toBe(sha256(fromHere(`../../../design/ui/${file}`)));
    }
    for (const licence of ["AtkinsonHyperlegibleNext-OFL.txt", "AtkinsonHyperlegibleMono-OFL.txt"]) {
      expect(readFileSync(fromHere(`../../assets/fonts/${licence}`), "utf8")).toContain("SIL OPEN FONT LICENSE Version 1.1");
    }

    const attribution = readFileSync(fromHere("../../../ATTRIBUTION.md"), "utf8");
    expect(attribution).toContain("Atkinson Hyperlegible Next");
    expect(attribution).toContain("Atkinson Hyperlegible Mono");
    expect(attribution).toContain("SIL Open Font License 1.1");
  });

  it("uses the system font until the UI font has loaded", () => {
    expect(textStyle("body", false).fontFamily).toBeUndefined();
    expect(textStyle("body", true).fontFamily).toBe(tokens.font.text);
    expect(textStyle("figure", true).fontFamily).toBe(tokens.font.figure);
  });
});
