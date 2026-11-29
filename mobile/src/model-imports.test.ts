import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const mobileDir = fileURLToPath(new URL("..", import.meta.url));
const requireImportsRule = "@typescript-eslint/no-require-imports";

describe("mobile asset imports (#274)", () => {
  const eslint = new ESLint({ cwd: mobileDir });

  it("allows bundled GLB model imports in models.ts", async () => {
    const [result] = await eslint.lintFiles(["src/models.ts"]);
    expect(result.fatalErrorCount).toBe(0);
    expect(result.messages.filter(({ ruleId }) => ruleId === requireImportsRule)).toEqual([]);
  }, 60_000);

  it("still warns on require() of a TypeScript module while allowing a PNG", async () => {
    const [result] = await eslint.lintText(
      'export const source = require("./models.ts");\nexport const sprite = require("../assets/sprite.png");\n',
      { filePath: "src/AssetImportProbe.ts" },
    );
    expect(result.fatalErrorCount).toBe(0);
    expect(result.messages.filter(({ ruleId }) => ruleId === requireImportsRule)).toMatchObject([
      { line: 1, severity: 1 },
    ]);
  }, 60_000);
});
