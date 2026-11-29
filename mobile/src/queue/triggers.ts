import type { FlushEvents } from "./queue";

/** The parts of NetInfo's state the queue reads. */
export type NetState = { isConnected: boolean | null; isInternetReachable: boolean | null };

export type TriggerSources = {
  /** NetInfo's `addEventListener`: calls back with each connectivity state; returns the unsubscribe function. */
  netInfo: (listener: (state: NetState) => void) => () => void;
  /** Calls back each time the app comes back to the foreground; returns the unsubscribe function. */
  resume: (listener: () => void) => () => void;
};

/** The flush triggers, plus `developNow` to fire one at once (a snapshot just saved). */
export type FlushTriggers = FlushEvents & { developNow(): void };

/**
 * Whether NetInfo says the phone has internet: connected, and not known to be unreachable. An unknown (`null`) state
 * counts as internet, so an upload is tried; the queue's ping is the real check (SPEC.md → Offline mechanics).
 */
export function hasInternet(state: NetState): boolean {
  return state.isConnected !== false && state.isInternetReachable !== false;
}

/**
 * `scheduleFlush`'s triggers (#60): `connectivity` each time NetInfo goes from no internet back to internet, `resume`
 * when the app comes back to the foreground, and `developNow` when a snapshot is just saved.
 */
export function flushTriggers(sources: TriggerSources): FlushTriggers {
  const developNow = new Set<() => void>();
  return {
    on(trigger, listener) {
      switch (trigger) {
        case "connectivity": {
          let online: boolean | undefined;
          return sources.netInfo((state) => {
            const now = hasInternet(state);
            const regained = online === false && now;
            online = now;
            if (!regained) return;
            console.log("offline: NetInfo has internet again; flushing the queue");
            listener();
          });
        }
        case "resume":
          return sources.resume(listener);
        case "developNow":
          developNow.add(listener);
          return () => void developNow.delete(listener);
      }
    },
    developNow() {
      developNow.forEach((listener) => listener());
    },
  };
}
