import { FindResult } from "../../../contracts/find-result";
import { identityHeaders } from "../identity";
import type { ApiClient } from "./client";

/**
 * A snapshot to upload: a Blob, or a file Expo's fetch reads with `bytes()`, such as expo-file-system's `File`.
 * Not React Native's `{ uri, name, type }`: Expo's fetch throws "Unsupported FormDataPart implementation" on it
 * (expo/src/winter/fetch/convertFormData.ts).
 */
export type SnapshotFile = Blob | { name: string; type: string; bytes(): Promise<Uint8Array> };

export type FindInput = {
  /** Generated once per snapshot by the caller, so a retry reuses it. */
  clientId: string;
  snapshot: SnapshotFile;
  /** The marker's catalogue species id (`traffic-cone`). */
  marker: string;
  h3: string;
  takenAt: string;
  simulated: boolean;
  /** Taken with no signal: the find earns +1 tier. Omitted means false. */
  offline?: boolean;
};

/**
 * What an upload came back with: the server's answer, or how it failed.
 * `offline`: it never got an answer (fetch threw, or nothing came back within 20 s), so it never reached the server.
 * An error is `rejected` (401: the shared secret is wrong) or `refused` (400/413: this snapshot will never be accepted).
 */
export type FindUpload =
  | { kind: "result"; result: FindResult }
  | { kind: "developing" }
  | { kind: "offline" }
  | { kind: "error"; reason: "rejected" | "refused" };

/** Which screen the Interact flow shows next; `offline` when the upload never reached the server (#60). */
export type FindScreen =
  | { screen: "popout"; local: NonNullable<FindResult["local"]> }
  | { screen: "developing" }
  | { screen: "miss"; text: string }
  | { screen: "error" }
  | { screen: "offline" };

/** The server's worst case is ~16 s. */
const FIND_TIMEOUT_MS = 20_000;

const MISS_TEXT = "Nothing stirs here… try something stranger.";

const DEVELOPING: FindUpload = { kind: "developing" };
const OFFLINE: FindUpload = { kind: "offline" };
const REJECTED: FindUpload = { kind: "error", reason: "rejected" };
const REFUSED: FindUpload = { kind: "error", reason: "refused" };

function findForm(input: FindInput): FormData {
  const form = new FormData();
  form.append("clientId", input.clientId);
  form.append("h3", input.h3);
  form.append("takenAt", input.takenAt);
  form.append("simulated", String(input.simulated));
  form.append("marker", input.marker);
  if (input.offline !== undefined) form.append("offline", String(input.offline));
  if (input.snapshot instanceof Blob) {
    form.append("snapshot", input.snapshot, "snapshot.jpg");
  } else {
    // Expo's fetch sends a part with `bytes()` as a file, using its `name` and `type` (expo/src/winter/fetch/convertFormData.ts).
    form.append("snapshot", input.snapshot as unknown as Blob);
  }
  return form;
}

function errorText(body: string): string {
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed && typeof parsed === "object" && "error" in parsed && typeof parsed.error === "string") {
      return parsed.error;
    }
  } catch {
    // Not JSON: fall through to the raw body.
  }
  return body;
}

function screenFor(result: FindResult): FindScreen {
  switch (result.status) {
    case "local":
      return result.local ? { screen: "popout", local: result.local } : { screen: "developing" };
    case "miss":
      return { screen: "miss", text: MISS_TEXT };
    case "developing":
      return { screen: "developing" };
  }
}

/**
 * Uploads a snapshot to `POST /api/finds` and turns the answer into a screen: `offline` when it never reached the
 * server (#60). Times out after 20 s (via `setTimeout`).
 */
export async function sendFind(input: FindInput, client: ApiClient): Promise<FindScreen> {
  const upload = await uploadFind(input, client);
  if (upload.kind === "result") return screenFor(upload.result);
  return { screen: upload.kind };
}

/** `sendFind` for a caller that only retries (#20): an upload that never reached the server is still `developing`. */
export async function submitFind(input: FindInput, client: ApiClient): Promise<FindScreen> {
  const screen = await sendFind(input, client);
  return screen.screen === "offline" ? { screen: "developing" } : screen;
}

/**
 * Uploads a snapshot to `POST /api/finds` and returns the validated `FindResult`, `developing`, `offline` when it got no
 * answer, or `error`. Times out after 20 s.
 */
export async function uploadFind(input: FindInput, client: ApiClient): Promise<FindUpload> {
  const headers = await identityHeaders(client.store);
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, FIND_TIMEOUT_MS);

  let status: number;
  let body: string;
  try {
    const res = await client.fetch(`${client.baseUrl}/api/finds`, {
      method: "POST",
      headers,
      body: findForm(input),
      signal: controller.signal,
    });
    status = res.status;
    body = await res.text();
  } catch (error) {
    const cause = timedOut
      ? `no answer within ${FIND_TIMEOUT_MS / 1000} s`
      : error instanceof Error
        ? error.message
        : String(error);
    console.warn(`find upload failed (${cause}): it never reached the server`);
    return OFFLINE;
  } finally {
    clearTimeout(timer);
  }

  if (status === 401) {
    console.error("find upload rejected: check APP_SHARED_SECRET");
    return REJECTED;
  }
  if (status === 400 || status === 413) {
    console.error(`find upload refused (${status}): ${errorText(body)}`);
    return REFUSED;
  }
  if (status < 200 || status >= 300) {
    console.warn(`find upload got ${status} (${errorText(body)}); showing developing`);
    return DEVELOPING;
  }

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    console.warn("find answer was not JSON; showing developing");
    return DEVELOPING;
  }
  const parsed = FindResult.safeParse(json);
  if (!parsed.success) {
    console.warn(`find answer failed FindResult validation (${parsed.error.message}); showing developing`);
    return DEVELOPING;
  }
  return { kind: "result", result: parsed.data };
}
