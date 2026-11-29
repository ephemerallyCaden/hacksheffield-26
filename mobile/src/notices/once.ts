import type { KeyValueStore } from "../identity";

/** The notices a player sees once: the safety notice before the first walk, the Gemini notice before the first Interact. */
export type NoticeId = "first-walk" | "first-interact";

/** A notice shown until the player presses OK, then never again on this phone. */
export interface OnceNotice {
  /** True until the notice is acknowledged. */
  pending(): Promise<boolean>;
  /** The player pressed OK. */
  acknowledge(): Promise<void>;
}

export function createOnceNotice(_store: KeyValueStore, _id: NoticeId): OnceNotice {
  throw new Error("not implemented");
}
