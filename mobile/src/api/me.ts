import type { PlayerProfile } from "../../../contracts/player-profile";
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

/** Fetches the player's collection from `GET /api/me`. Never throws. */
export async function fetchProfile(client: ApiClient): Promise<ProfileFetch> {
  void client;
  throw new Error("not implemented");
}
