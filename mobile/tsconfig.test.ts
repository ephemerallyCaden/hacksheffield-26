import path from "node:path";
import ts from "typescript";
import { describe, expect, test } from "vitest";

const MOBILE = import.meta.dirname;
const CONFIG = path.join(MOBILE, "tsconfig.json");
// A mobile test that loads a fixture the way root tests do. Virtual, so it never lands in the real typecheck.
const PROBE = path.join(MOBILE, "src", "__fixture-probe__.test.ts");
const PROBE_SOURCE = `import { readFileSync } from "node:fs";
import path from "node:path";

export const fixture: unknown = JSON.parse(
  readFileSync(path.join(import.meta.dirname, "..", "..", "fixtures", "example.json"), "utf8"),
);
`;

function typecheckProbe(): string[] {
  const read = ts.readConfigFile(CONFIG, ts.sys.readFile);
  if (read.error) throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, "\n"));
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, MOBILE, undefined, CONFIG);
  const host = ts.createCompilerHost(parsed.options);
  const getSourceFile = host.getSourceFile.bind(host);
  const fileExists = host.fileExists.bind(host);
  const readFile = host.readFile.bind(host);
  host.getSourceFile = (fileName, languageVersion, ...rest) =>
    path.resolve(fileName) === PROBE
      ? ts.createSourceFile(fileName, PROBE_SOURCE, languageVersion, true)
      : getSourceFile(fileName, languageVersion, ...rest);
  host.fileExists = (fileName) => path.resolve(fileName) === PROBE || fileExists(fileName);
  host.readFile = (fileName) => (path.resolve(fileName) === PROBE ? PROBE_SOURCE : readFile(fileName));
  const program = ts.createProgram({ rootNames: [PROBE], options: parsed.options, host });
  return ts
    .getPreEmitDiagnostics(program)
    .map((d) => `TS${d.code}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`);
}

describe("mobile tsconfig", () => {
  test("mobile/tsconfig.json type-checks test files that use node:fs/import.meta.dirname", () => {
    expect(typecheckProbe()).toEqual([]);
  }, 30_000);
});
