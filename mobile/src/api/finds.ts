import type { FindResult } from "../../../contracts/find-result";
import type { ApiClient } from "./client";

/** A snapshot to upload: a Blob, or a React Native file reference. */
export type SnapshotFile = Blob | { uri: string; name: string; type: string };

export type FindInput = {
  /** Generated once per snapshot by the caller, so a retry reuses it. */
  clientId: string;
  snapshot: SnapshotFile;
  /** The marker's catalogue species id (`traffic-cone`, or `unknown`). */
  marker: string;
  h3: string;
  takenAt: string;
  simulated: boolean;
};

/** Which screen the Interact flow shows next. */
export type FindScreen =
  | { screen: "popout"; local: NonNullable<FindResult["local"]> }
  | { screen: "developing" }
  | { screen: "miss"; text: string }
  | { screen: "duplicate"; text: string }
  | { screen: "error" };

/** Uploads a snapshot to `POST /api/finds` and turns the answer into a screen. Times out after 20 s (via `setTimeout`). */
export async function submitFind(input: FindInput, client: ApiClient): Promise<FindScreen> {
  void input;
  void client;
  throw new Error("not implemented");
}
