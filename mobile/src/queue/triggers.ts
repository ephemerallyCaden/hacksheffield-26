import type { FlushEvents } from "./queue";

/** The parts of NetInfo's state the queue reads. */
export type NetState = { isConnected: boolean | null; isInternetReachable: boolean | null };

export type TriggerSources = {
  /** NetInfo's `addEventListener`: calls back with each connectivity state; returns the unsubscribe function. */
  netInfo: (listener: (state: NetState) => void) => () => void;
  /** Calls back each time the app comes back to the foreground; returns the unsubscribe function. */
  resume: (listener: () => void) => () => void;
};

/** The flush triggers, plus the journal's Develop now. */
export type FlushTriggers = FlushEvents & { developNow(): void };

/** `scheduleFlush`'s triggers from NetInfo (regaining internet), the app coming back, and Develop now. */
export function flushTriggers(sources: TriggerSources): FlushTriggers {
  void sources;
  throw new Error("not implemented");
}
