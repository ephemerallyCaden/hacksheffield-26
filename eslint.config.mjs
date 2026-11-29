import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import serverBoundary from "./eslint-rules/server-boundary.mjs";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    plugins: { "server-boundary": serverBoundary },
    rules: {
      "server-boundary/no-server-import-in-client": "error",
      "server-boundary/server-only-import": "error",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".sandboxes/**",
    "mobile/**",
    "pipeline/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
