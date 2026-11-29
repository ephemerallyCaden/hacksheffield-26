import type { DemoReset } from "../../contracts/demo-reset";
import type { ApiClient } from "./api/client";

/** What Debug's Reset to demo start (#510) works with: the API, and the phone's own resets. */
export type DemoResetDeps = {
  client: ApiClient;
  /** Debug's Clear saved prints (#466). */
  clearPrints: () => Promise<void>;
  /** Debug's Forget revealed hexes: back to the explored seed a fresh install starts with (#396, #466). */
  forgetRevealed: () => Promise<void>;
};

/** The server and the phone are back at the seeded start, or nothing was reset and `message` says why. */
export type DemoResetOutcome = { kind: "reset"; seeded: DemoReset } | { kind: "failed"; message: string };

/** Debug → Reset to demo start, once confirmed: the server resets this phone's own player, then the phone resets. */
export async function resetToDemoStart(deps: DemoResetDeps): Promise<DemoResetOutcome> {
  throw new Error(`not implemented: resetToDemoStart(${deps.client.baseUrl})`);
}
