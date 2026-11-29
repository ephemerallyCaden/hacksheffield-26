import { PlayerProfile } from "../../../contracts/player-profile";
import type { KeyValueStore } from "../identity";
import type { ApiClient } from "./client";
import { fetchProfile, type ProfileError } from "./me";

/** The store key the last good `PlayerProfile` lives under. */
const PROFILE_KEY = "me.profile";

/** The last good profile from `store`; a missing, dropped, unreadable or invalid cache is null. */
export async function cachedProfile(store: KeyValueStore): Promise<PlayerProfile | null> {
  try {
    const raw = await store.getItem(PROFILE_KEY);
    if (raw === null) return null;
    const parsed = PlayerProfile.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Puts `equipped` in the saved profile, so the map wears what was just put on even with no signal (#235). */
export async function saveEquipped(store: KeyValueStore, equipped: PlayerProfile["equipped"]): Promise<void> {
  const saved = await cachedProfile(store);
  if (!saved) return;
  try {
    await store.setItem(PROFILE_KEY, JSON.stringify({ ...saved, equipped }));
  } catch (error) {
    console.warn(`profile: could not save what is worn: ${String(error)}`);
  }
}

/** Drops the saved profile (Reset to demo start, #510), so nothing shows the old one before `GET /api/me` answers again. */
export async function forgetProfile(store: KeyValueStore): Promise<void> {
  try {
    await store.setItem(PROFILE_KEY, JSON.stringify(null));
  } catch (error) {
    console.warn(`profile: could not drop the saved profile: ${String(error)}`);
  }
}

/**
 * The player's profile from `GET /api/me`, saved on the phone when it arrives. When the fetch fails it falls back to
 * the saved profile with a log line (C2), so the HUD still shows with no signal; `error` only when nothing is saved.
 */
export async function loadProfile(client: ApiClient): Promise<{ profile: PlayerProfile } | { error: ProfileError }> {
  const result = await fetchProfile(client);
  if (result.kind !== "profile") {
    const saved = await cachedProfile(client.store);
    if (!saved) return { error: result };
    console.warn(`profile: GET /api/me failed (${result.kind}); using the saved profile`);
    return { profile: saved };
  }
  try {
    await client.store.setItem(PROFILE_KEY, JSON.stringify(result.profile));
  } catch (error) {
    console.warn(`profile: could not save the profile: ${String(error)}`);
  }
  return { profile: result.profile };
}
