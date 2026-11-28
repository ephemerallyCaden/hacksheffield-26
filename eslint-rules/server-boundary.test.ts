import path from "node:path";
import { ESLint } from "eslint";
import { beforeAll, describe, expect, test } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
let eslint: ESLint;

beforeAll(async () => {
  eslint = new ESLint({ cwd: ROOT });
  await eslint.lintText("export {};\n", { filePath: path.join(ROOT, "src/client/warmup.ts") });
}, 60_000); // A cold ESLint start (config, plugins, TS parser) took 9-30 s on a Windows laptop; pay it once here, not in the first test (#31).

async function boundaryErrors(file: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath: path.join(ROOT, file) });
  return result.messages.filter((message) => message.ruleId?.startsWith("server-boundary/"));
}

describe("server/client import boundary (AGENTS.md C1)", () => {
  test("src/client/** importing @/server/* is an error that names the fix", async () => {
    const errors = await boundaryErrors("src/client/example.ts", 'import { loadEnv } from "@/server/env";\nloadEnv();\n');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ ruleId: "server-boundary/no-server-import-in-client", severity: 2 });
    expect(errors[0].message).toContain("route handler in src/app/api/");
  });

  test('a "use client" file importing src/server by relative path is an error', async () => {
    const code = '"use client";\nimport { loadEnv } from "../../server/env";\nexport const env = loadEnv;\n';
    const errors = await boundaryErrors("src/app/play/example.tsx", code);
    expect(errors.map((error) => error.ruleId)).toEqual(["server-boundary/no-server-import-in-client"]);
  });

  test("a Server Component may import @/server/*", async () => {
    const errors = await boundaryErrors("src/app/play/example.tsx", 'import { loadEnv } from "@/server/env";\nexport const env = loadEnv;\n');
    expect(errors).toEqual([]);
  });

  test('a src/server module without import "server-only" is an error', async () => {
    const errors = await boundaryErrors("src/server/example.ts", "export const answer = 42;\n");
    expect(errors.map((error) => error.ruleId)).toEqual(["server-boundary/server-only-import"]);
  });
});
