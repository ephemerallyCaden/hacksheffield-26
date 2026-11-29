import type { KeyValueStore } from "../identity";

/**
 * The notices a player sees once: the safety notice before the first walk, and the Gemini notice before the first
 * Interact. Both are on the map's first screen, before the first walk (#291).
 */
export type NoticeId = "first-walk" | "first-interact";

/** A notice shown until the player presses OK, then never again on this phone. */
export interface OnceNotice {
  readonly id: NoticeId;
  /** True until the notice is acknowledged. A store that can't be read shows the notice. */
  pending(): Promise<boolean>;
  /** The player pressed OK. If the store can't save it, the notice still stays hidden until the app restarts. */
  acknowledge(): Promise<void>;
}

export function createOnceNotice(store: KeyValueStore, id: NoticeId): OnceNotice {
  const key = `notices.${id}`;
  let acknowledged = false;
  return {
    id,
    async pending() {
      if (acknowledged) return false;
      try {
        acknowledged = (await store.getItem(key)) !== null;
      } catch (error) {
        console.warn(`notices: could not read ${key}, showing the notice: ${String(error)}`);
      }
      return !acknowledged;
    },
    async acknowledge() {
      acknowledged = true;
      try {
        await store.setItem(key, "ok");
      } catch (error) {
        console.warn(`notices: could not save ${key}, it will show again after a restart: ${String(error)}`);
      }
    },
  };
}

/** Several show-once notices on one screen with one OK (#291). */
export interface NoticeScreen {
  /** The notices still to show, in order; empty once each has had its OK. */
  pending(): Promise<NoticeId[]>;
  /** The screen's one OK: acknowledges every notice on it. */
  acknowledge(): Promise<void>;
}

export function createNoticeScreen(notices: readonly OnceNotice[]): NoticeScreen {
  return {
    async pending() {
      const pending = await Promise.all(notices.map((notice) => notice.pending()));
      return notices.filter((_, i) => pending[i]).map((notice) => notice.id);
    },
    async acknowledge() {
      await Promise.all(notices.map((notice) => notice.acknowledge()));
    },
  };
}

/** The map's notice screen before the first walk (#291). */
export function createFirstScreen(_store: KeyValueStore): NoticeScreen {
  throw new Error("not implemented");
}
