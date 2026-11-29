import type { PlayerProfile } from "../../../contracts/player-profile";
import type { KeyValueStore } from "../identity";
import type { ApiClient } from "./client";
import type { ProfileError } from "./me";

/** The last good profile from `store`; a missing, unreadable or invalid cache is null. */
export async function cachedProfile(store: KeyValueStore): Promise<PlayerProfile | null> {
  void store;
  throw new Error("not implemented");
}

/**
 * The player's profile from `GET /api/me`, saved on the phone when it arrives. When the fetch fails it falls back to
 * the saved profile with a log line (C2), so the HUD still shows with no signal; `error` only when nothing is saved.
 */
export async function loadProfile(client: ApiClient): Promise<{ profile: PlayerProfile } | { error: ProfileError }> {
  void client;
  throw new Error("not implemented");
}
