import type { KeyValueStore } from "../identity";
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
  /** Reads the remembered Later (#466). */
  load(): Promise<void>;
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

const NONE: ReconnectView = { show: "none" };

/** Whether a card is a print ready to develop: answered by the server, and its Local not yet revealed. */
export function isReady(card: Card): card is ReadyPrint {
  return card.state === "developed" && !card.poppedOut;
}

const sheetTitle = (n: number) => `${n} ${n === 1 ? "print" : "prints"} ready to develop`;

/**
 * The saved prints' develop flow over the queue's cards (#443). Once the queue's flush brings back a print's answer,
 * the sheet comes up wherever the player is, except while AR mode runs a find. Develop opens one print's develop step;
 * its reveal is marked on the card (`poppedOut`), so it happens once, across restarts too. Later hides the sheet until
 * another print comes back; the journal's Develop now still opens each one.
 */
export function createReconnect(store: Pick<CardStore, "watch" | "save">, kv?: KeyValueStore): Reconnect {
  void kv;
  let cards: Card[] = [];
  let busy = false;
  let dismissed = new Set<string>();
  let developing: ReadyPrint | undefined;
  /** Revealed this session, before (or even if never) the card's save lands. */
  const revealed = new Set<string>();
  let current: ReconnectView = NONE;
  const listeners = new Set<() => void>();

  const ready = () => cards.filter((card): card is ReadyPrint => isReady(card) && !revealed.has(card.clientId));

  function compute(): ReconnectView {
    if (developing) return current.show === "develop" && current.print === developing ? current : { show: "develop", print: developing };
    const prints = ready();
    if (busy || !prints.some((card) => !dismissed.has(card.clientId))) return NONE;
    const title = sheetTitle(prints.length);
    const same = current.show === "sheet" && current.title === title && current.prints.every((card, i) => card === prints[i]);
    return same ? current : { show: "sheet", title, prints };
  }

  function update() {
    const next = compute();
    if (next === current) return;
    if (next.show === "sheet" && current.show !== "sheet") console.log(`reconnect: ${next.title}; showing the sheet`);
    current = next;
    listeners.forEach((listener) => listener());
  }

  store.watch((list) => {
    cards = list;
    update();
  });

  return {
    async load() {
      throw new Error("not implemented");
    },

    view: () => current,

    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    setBusy(next) {
      busy = next;
      update();
    },

    dismiss() {
      dismissed = new Set(ready().map((card) => card.clientId));
      update();
    },

    develop(clientId) {
      if (developing) return;
      const prints = ready();
      const print = clientId === undefined ? prints[0] : prints.find((card) => card.clientId === clientId);
      if (!print) {
        console.warn(`reconnect: no print ${clientId ?? ""} ready to develop`);
        return;
      }
      developing = print;
      update();
    },

    async reveal() {
      const print = developing;
      if (!print || revealed.has(print.clientId)) return false;
      revealed.add(print.clientId);
      try {
        await store.save({ ...print, poppedOut: true });
      } catch (error) {
        console.warn(`reconnect: could not mark ${print.clientId} revealed (${String(error)}); it may come up again after a restart`);
      }
      return true;
    },

    done() {
      developing = undefined;
      update();
    },
  };
}
