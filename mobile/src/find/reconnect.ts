import type { Card } from "../queue/queue";
import type { CardStore } from "../queue/store";

/** A saved print the server has answered, whose Local the player hasn't revealed yet: ready to develop (#443). */
export type ReadyPrint = Extract<Card, { state: "developed" }>;

/** What the app shows for the saved prints, over whichever screen is open (#443). */
export type ReconnectView =
  | { show: "none" }
  /** "N prints ready to develop": the ready prints, in the order they were saved. */
  | { show: "sheet"; title: string; prints: ReadyPrint[] }
  /** One print's develop step, then its reveal. */
  | { show: "develop"; print: ReadyPrint };

export type Reconnect = {
  /** What to show now; the same object until something changes, for `useSyncExternalStore`. */
  view(): ReconnectView;
  /** Calls `listener` after each change to `view()`; returns the function that stops it. */
  subscribe(listener: () => void): () => void;
  /** AR mode is running a find: the sheet waits until it ends. */
  setBusy(busy: boolean): void;
  /** The sheet's Later: it hides until another print comes back. */
  dismiss(): void;
  /** Opens the develop step: the sheet's first print, or (the journal's Develop now) the ready print `clientId`. */
  develop(clientId?: string): void;
  /** The print has developed: marks it revealed on the phone and resolves `true` the first time only. */
  reveal(): Promise<boolean>;
  /** The reveal is over. */
  done(): void;
};

/** Whether a card is a print ready to develop: answered by the server, and its Local not yet revealed. */
export function isReady(card: Card): card is ReadyPrint {
  void card;
  throw new Error("not implemented");
}

/** The saved prints' develop flow over the queue's cards (#443). */
export function createReconnect(store: Pick<CardStore, "watch" | "save">): Reconnect {
  void store;
  throw new Error("not implemented");
}
