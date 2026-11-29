import { DemoReset } from "../../contracts/demo-reset";
import type { ApiClient } from "./api/client";
import { forgetProfile } from "./api/profile-cache";
import { request, type ApiError } from "./api/request";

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

const ERROR_MESSAGES: Record<ApiError["kind"], string> = {
  unauthorized: "The server refused the app's secret, so nothing was reset.",
  server: "The server couldn't reset, so nothing was reset.",
  timeout: "The server took too long to answer, so nothing was reset.",
  network: "Couldn't reach the server, so nothing was reset.",
  invalid: "The server's answer couldn't be read. Try again.",
};

/** Why the server didn't reset, as the confirm sheet says it: while it's off (404) or this phone isn't listed (403), what to set. */
function whyNot(error: ApiError): string {
  if (error.kind === "server" && error.status === 404) {
    return "Reset is off on the server. Set DEMO_RESET_ENABLED=1 there (docs/demo.md), then try again.";
  }
  if (error.kind === "server" && error.status === 403) {
    return "The server doesn't let this phone reset. Add its device id to DEMO_RESET_DEVICES there (docs/demo.md).";
  }
  return ERROR_MESSAGES[error.kind];
}

/**
 * Debug → Reset to demo start, once confirmed: the server resets this phone's own player, then the phone resets its own
 * state. If the server doesn't, the phone keeps everything and the outcome says why. Never throws; times out after 10 s.
 */
export async function resetToDemoStart({ client, clearPrints, forgetRevealed }: DemoResetDeps): Promise<DemoResetOutcome> {
  const answer = await request(client, "demo reset", "/api/demo/reset", { method: "POST" }, DemoReset);
  if (answer.kind === "expected") return { kind: "failed", message: ERROR_MESSAGES.invalid };
  if (answer.kind !== "ok") return { kind: "failed", message: whyNot(answer) };
  await clearPrints();
  await forgetRevealed();
  await forgetProfile(client.store);
  const { finds, badges, waypoints } = answer.data;
  console.log(`demo reset: back at the demo start, with ${finds} past finds, ${badges} badges and ${waypoints} Waypoints`);
  return { kind: "reset", seeded: answer.data };
}
