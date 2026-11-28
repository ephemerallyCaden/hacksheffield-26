import type { z } from "zod";
import { TierStyles } from "./tier";

/**
 * Which contract every recorded fixture must satisfy: `fixtures/<dir>/**.json` is validated against `schema`.
 * Adding a contract: export the schema from its own file here in `contracts/`, add a fixture under `fixtures/`,
 * and add the pair below. `contracts.test.ts` fails on a fixture without a contract, and on a contract without a fixture.
 */
export const FIXTURE_CONTRACTS: ReadonlyArray<{ dir: string; schema: z.ZodType }> = [
  { dir: "tier", schema: TierStyles },
];
