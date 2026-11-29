import Storage from "expo-sqlite/kv-store";
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { NoticeModal } from "./NoticeModal";
import { createOnceNotice } from "./once";
import { createSignalWatch, type SignalLayers, type SignalWarning } from "./signal";

type Props = SignalLayers & {
  /** The res-9 hex the adventurer stands in. */
  cell: string;
};

const FIRST_WALK = {
  title: "Before you set off",
  body:
    "Off the Grid can lead you to places without mobile signal, where you may not be able to call for help or load the " +
    "map. Tell someone where you're going, keep to paths you can find your way back from, and look up from the screen " +
    "while you walk.",
};

const WARNINGS: Record<SignalWarning, { title: string; body: string }> = {
  hint: {
    title: "Careful: a hidden gem nearby",
    body:
      "Hidden gems are in places few people go, and the signal there may drop out. Make sure someone knows where you " +
      "are, stay on safe paths, and turn back if it doesn't feel right.",
  },
  deadZone: {
    title: "Careful: no signal ahead",
    body:
      "This area has little or no mobile signal. You may not be able to call for help or load the map until you're " +
      "back. Make sure someone knows where you are, and keep to paths you can find your way back from.",
  },
};

/** Module scope, not component state: the map unmounts when AR opens, and no notice may show again on its return. */
const firstWalk = createOnceNotice(Storage, "first-walk");
const watch = createSignalWatch();

/** The no-signal warning on screen until its OK. */
const warning = (() => {
  let current: SignalWarning | null = null;
  const listeners = new Set<() => void>();
  return {
    current: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(next: SignalWarning | null) {
      current = next;
      for (const listener of listeners) listener();
    },
  };
})();

/**
 * The map's safety notices (#64): a one-time notice when the map first opens, before the first walk, and a stronger
 * warning each time the adventurer enters a hidden-gem hint area or a dead-zone area.
 */
export function MapNotices({ cell, hints, deadZones }: Props) {
  const [firstWalkPending, setFirstWalkPending] = useState(false);
  const shown = useSyncExternalStore(warning.subscribe, warning.current);

  useEffect(() => {
    let live = true;
    void firstWalk.pending().then((pending) => {
      if (live) setFirstWalkPending(pending);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const entered = watch.enter(cell, { hints, deadZones });
    if (entered) warning.set(entered);
  }, [cell, hints, deadZones]);

  function acknowledgeFirstWalk() {
    setFirstWalkPending(false);
    void firstWalk.acknowledge();
  }

  return (
    <>
      <NoticeModal visible={firstWalkPending} {...FIRST_WALK} onOk={acknowledgeFirstWalk} />
      {shown && <NoticeModal visible={!firstWalkPending} tone="warning" {...WARNINGS[shown]} onOk={() => warning.set(null)} />}
    </>
  );
}
