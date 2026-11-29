import { PlayerProfile } from "../../../contracts/player-profile";
import { identityHeaders } from "../identity";
import type { ApiClient } from "./client";

/** What `GET /api/me` came back with: the validated profile, or how it failed. */
export type ProfileFetch =
  | { kind: "profile"; profile: PlayerProfile }
  | { kind: "unauthorized" }
  | { kind: "server"; status: number }
  | { kind: "timeout" }
  | { kind: "network" }
  | { kind: "invalid" };

/** The ways a profile fetch can fail. */
export type ProfileError = Exclude<ProfileFetch, { kind: "profile" }>;

const PROFILE_TIMEOUT_MS = 10_000;

/** Fetches the player's collection from `GET /api/me` and validates it against `PlayerProfile`. Never throws; times out after 10 s. */
export async function fetchProfile(client: ApiClient): Promise<ProfileFetch> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, PROFILE_TIMEOUT_MS);

  let status: number;
  let body: string;
  try {
    const res = await client.fetch(`${client.baseUrl}/api/me`, {
      method: "GET",
      headers: await identityHeaders(client.store),
      signal: controller.signal,
    });
    status = res.status;
    body = await res.text();
  } catch (error) {
    if (timedOut) {
      console.warn(`profile fetch got no answer within ${PROFILE_TIMEOUT_MS / 1000} s`);
      return { kind: "timeout" };
    }
    console.warn(`profile fetch failed (${error instanceof Error ? error.message : String(error)})`);
    return { kind: "network" };
  } finally {
    clearTimeout(timer);
  }

  if (status === 401) {
    console.error("profile fetch rejected (401): check X-Device-Id and APP_SHARED_SECRET");
    return { kind: "unauthorized" };
  }
  if (status < 200 || status >= 300) {
    console.warn(`profile fetch got ${status}`);
    return { kind: "server", status };
  }

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    console.warn("profile answer was not JSON");
    return { kind: "invalid" };
  }
  const parsed = PlayerProfile.safeParse(json);
  if (!parsed.success) {
    console.warn(`profile answer failed PlayerProfile validation (${parsed.error.message})`);
    return { kind: "invalid" };
  }
  return { kind: "profile", profile: parsed.data };
}
