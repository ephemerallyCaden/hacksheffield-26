import type { FindInput, FindScreen } from "../api/finds";

/**
 * What the find flow shows once a find stops developing: #43's screens, "Can't reach the server", or `offline` at once
 * when an upload never reached the server (#60: `developOrSave` saves it undeveloped).
 */
export type DevelopedScreen = Exclude<FindScreen, { screen: "developing" } | { screen: "error" }> | { screen: "unreachable"; text: string };

export type DevelopDeps = {
  /** `sendFind`, bound to the API client. */
  submit: (input: FindInput) => Promise<FindScreen>;
  /** Resolves after `ms`; injected so tests don't wait. */
  wait: (ms: number) => Promise<void>;
  /** Called on each `developing` answer, so the screen can say "Still developing…". */
  onDeveloping?: () => void;
  /** Aborted when the player leaves AR mode: no more retries. */
  signal?: AbortSignal;
};

const RETRY_MS = 3_000;
const MAX_RETRIES = 5;
const UNREACHABLE: DevelopedScreen = { screen: "unreachable", text: "Can't reach the server" };

/** Submits a find, then resubmits the same input every 3 s while it is still developing, at most 5 times. */
export async function developFind(input: FindInput, deps: DevelopDeps): Promise<DevelopedScreen> {
  for (let retry = 0; ; retry++) {
    if (deps.signal?.aborted) return UNREACHABLE;
    const screen = await deps.submit(input);
    // A 400/401/413 never succeeds on a retry, so it ends the find at once (submitFind logs which it was).
    if (screen.screen === "error") return UNREACHABLE;
    if (screen.screen !== "developing") return screen;
    if (retry === MAX_RETRIES) {
      console.warn(`find ${input.clientId} still developing after ${MAX_RETRIES} retries; showing "can't reach the server"`);
      return UNREACHABLE;
    }
    deps.onDeveloping?.();
    await deps.wait(RETRY_MS);
  }
}
