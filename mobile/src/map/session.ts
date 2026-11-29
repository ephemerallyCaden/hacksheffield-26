import { latLngToCell } from "h3-js";
import type { FindInput } from "../api/finds";
import type { DemoRoute } from "./demo-routes";
import { createRevealer, HEX_RESOLUTION, type KeyValueStore, type LatLng, loadRevealed, saveRevealed } from "./reveal";
import { type Clock, simulateWalk as walkTrack, type WalkPosition } from "./walk";

/** What the map screen draws. Positions and revealed hexes stay on the phone (P1). */
export interface MapState {
  player: LatLng;
  revealed: ReadonlySet<string>;
  /**
   * The newest never-entered hex walked into ("Something stirs here"), or a demo route's destination just arrived in
   * (#435), until the player opens AR from it.
   */
  stirring: string | null;
  walking: boolean;
  /** "Use real location" (#326): the player follows the phone's location, not the demo track. Off by default. */
  realLocation: boolean;
  /** Why real location could not start (access refused, location off), shown under the Debug toggle; otherwise null. */
  locationError: string | null;
  /** The demo route "Simulate walk" follows (#435), by id; null for the default walk. */
  demoRoute: string | null;
}

/** The phone's location, foreground only, injected so tests feed their own fixes (T2). */
export interface LocationSource {
  /** Asks for foreground location access (Android's prompt); true if granted. */
  requestPermission(): Promise<boolean>;
  /** Calls `onFix` with each position fix until the returned function is called. */
  watch(onFix: (position: LatLng) => void): Promise<() => void>;
}

/** The map's walk and reveal state. It lives outside the screen, so it survives the shell unmounting the map. */
export interface MapSession {
  /** The same object until something changes (for `useSyncExternalStore`). */
  state(): MapState;
  subscribe(listener: () => void): () => void;
  /** Loads the saved revealed hexes; later calls return the same promise. */
  load(): Promise<void>;
  /**
   * Walks the player along the track until it walks into a never-entered hex, which stirs, and pauses there (#291); the
   * next call carries on from there, and one after the track's end starts it again. The hex the walk sets off from is
   * revealed without a stir, and from the start the run to the first new hex plays at double speed. With a
   * `destination`, the default walk instead reveals the hexes on its way, stirs only in the destination, and runs to
   * the track's end, all at that speed (#492). Does nothing while a walk is running or real location is on, and stops when real location
   * turns on.
   */
  simulateWalk(): Promise<void>;
  /** The player opened AR from "Something stirs here". */
  answerStir(): void;
  /**
   * Debug: forgets every hex the player revealed, back to the explored seed a fresh install starts with (#466), and puts
   * the player back at the track's start (with real location on, where it stands), so the walk reveals again.
   */
  forgetRevealed(): Promise<void>;
  /**
   * Debug (#492): "Reset the walk". Fogs the default walk's hexes again, all but those in the explored seed, keeping
   * everything else revealed, and puts the player back on the default walk at its start (with real location on, where it
   * stands), so the walk reveals them again.
   */
  resetWalk(): Promise<void>;
  /** Debug: reveals every cell given (the board) without walking or stirring, so a district can show charted. */
  revealBoard(cells: Iterable<string>): Promise<void>;
  /**
   * Debug: "Use real location", saved on the phone. On, it asks for location access, and each fix moves the player and
   * reveals a never-entered hex, which stirs; refused, it turns back off and says why. Off, the player is back where the
   * walk left it.
   */
  setRealLocation(on: boolean): Promise<void>;
  /** Where a find made now is, as the server sees it (P1): the player's res-9 hex, and whether that position is simulated. */
  place(): Pick<FindInput, "h3" | "simulated">;
  /**
   * Debug (#435): the walk "Simulate walk" follows from now on, a demo route by id or the default walk (null). It isn't
   * saved, so the app always starts on the default walk. The player goes to its start, unless real location is on.
   * Does nothing while a walk is running.
   */
  chooseRoute(id: string | null): Promise<void>;
  /**
   * Debug (#435): "Go to the Cathedral" and the like. Puts the player at the demo route's end, in its destination hex,
   * as if the walk had just arrived and AR had opened from its stir, with real location off, so a find there is sent
   * with that hex. Does nothing while a walk is running.
   */
  goTo(id: string): Promise<void>;
}

export interface MapSessionOptions {
  store: KeyValueStore;
  clock: Clock;
  track: readonly WalkPosition[];
  /** The phone's location, for "Use real location"; without one, it can't turn on. */
  location?: LocationSource;
  /**
   * The hexes a fresh install starts with revealed, while no revealed set is saved (#396), and Forget revealed hexes
   * goes back to (#466); none if omitted.
   */
  seed?: Iterable<string>;
  /** The demo routes Debug can choose (#435); arriving in one's destination hex always stirs. None if omitted. */
  routes?: readonly DemoRoute[];
  /**
   * Where the default walk goes (#492): on it, each never-entered hex is revealed without stirring or pausing, and the
   * walk runs on to this hex, which always stirs. Without one, each never-entered hex stirs and pauses the walk (#291).
   */
  destination?: string;
}

/** From the track's start, the walk plays this many times faster until its first stir (#291). */
const SET_OFF_SPEED = 2;
/** The store key "Use real location" is saved under. */
const REAL_LOCATION_KEY = "map.realLocation";
const REFUSED =
  "Location access was refused, so the map keeps the simulated walk. Allow location for this app in Android's settings to use real location.";

const positionOf = ({ lat, lng }: LatLng): LatLng => ({ lat, lng });
const startOf = (track: readonly WalkPosition[]) => positionOf(track[0]);
const cellOf = ({ lat, lng }: LatLng) => latLngToCell(lat, lng, HEX_RESOLUTION);

/** A store that fails to load or save leaves the reveal in memory only, with a warning in the log (C2). */
export function createMapSession({
  store,
  clock,
  track,
  location,
  seed = [],
  routes = [],
  destination,
}: MapSessionOptions): MapSession {
  const explored = [...seed];
  /** The demo routes' destinations and the default walk's: arriving in one always stirs, revealed or not (#435, #492). */
  const destinations = new Set([...routes.map((route) => route.destination), ...(destination ? [destination] : [])]);
  const listeners = new Set<() => void>();
  let revealer = createRevealer();
  let state: MapState = {
    player: startOf(track),
    revealed: new Set(),
    stirring: null,
    walking: false,
    realLocation: false,
    locationError: null,
    demoRoute: null,
  };
  let loading: Promise<void> | undefined;
  /** The track "Simulate walk" follows: the default walk, or the chosen demo route's. */
  let walk = track;
  /** The track position the walk goes to next. */
  let next = 0;
  /** Stops the phone's location fixes, while real location is on. */
  let stopFixes: (() => void) | undefined;

  function update(change: Partial<MapState>) {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  }

  async function save() {
    try {
      await saveRevealed(store, revealer.revealed());
    } catch (error) {
      console.warn(`map: could not save the revealed hexes, keeping them in memory: ${String(error)}`);
    }
  }

  async function saveRealLocation(on: boolean) {
    try {
      await store.setItem(REAL_LOCATION_KEY, String(on));
    } catch (error) {
      console.warn(`map: could not save "Use real location", keeping it in memory: ${String(error)}`);
    }
  }

  function load() {
    loading ??= Promise.all([
      loadRevealed(store, explored).catch((error: unknown) => {
        console.warn(`map: could not load the revealed hexes, starting with none: ${String(error)}`);
        return new Set<string>();
      }),
      store.getItem(REAL_LOCATION_KEY).then(
        (saved) => saved === "true",
        (error: unknown) => {
          console.warn(`map: could not load "Use real location", leaving it off: ${String(error)}`);
          return false;
        },
      ),
    ]).then(async ([saved, realLocation]) => {
      revealer = createRevealer({ revealed: saved });
      update({ revealed: saved, realLocation });
      if (realLocation) await follow();
    });
    return loading;
  }

  /**
   * Moves the player, from the walk or a location fix. A never-entered hex is revealed, and stirs if `stir`; so does
   * arriving from another hex in a demo route's destination, even a revealed one (#435). True if it revealed or stirred.
   */
  function enter(player: LatLng, stir: boolean): boolean {
    const cell = revealer.enter(player);
    if (cell !== null) {
      const revealed = new Set(revealer.revealed());
      update(stir ? { player, revealed, stirring: cell } : { player, revealed });
      return true;
    }
    const here = cellOf(player);
    if (stir && destinations.has(here) && here !== cellOf(state.player)) {
      update({ player, stirring: here });
      return true;
    }
    update({ player });
    return false;
  }

  /** Real location could not start: it turns back off, saved, and the Debug panel says why (C2). */
  async function giveUp(reason: string) {
    console.warn(`map: ${reason}`);
    update({ realLocation: false, locationError: reason });
    await saveRealLocation(false);
  }

  /** Asks for location access, then feeds each fix into the same reveal as the walk; every new hex stirs. */
  async function follow() {
    try {
      if (!location || !(await location.requestPermission())) {
        await giveUp(REFUSED);
        return;
      }
      const stop = await location.watch((position) => {
        if (state.realLocation && enter(position, true)) void save();
      });
      unfollow();
      if (state.realLocation) stopFixes = stop;
      else stop();
    } catch (error) {
      const cause = error instanceof Error ? error.message : String(error);
      await giveUp(`Could not start real location (${cause}), so the map keeps the simulated walk.`);
    }
  }

  function unfollow() {
    stopFixes?.();
    stopFixes = undefined;
  }

  function routeOf(id: string): DemoRoute | undefined {
    const route = routes.find((candidate) => candidate.id === id);
    if (!route) console.warn(`map: there is no demo route "${id}"`);
    return route;
  }

  /** The track from `next` on, timed from now: from the start, sped up (the walk pauses at its first stir). */
  function leg(): readonly WalkPosition[] {
    const [from, speed] = next === 0 ? [0, SET_OFF_SPEED] : [walk[next - 1].offsetMs, 1];
    return walk.slice(next).map((position) => ({ ...position, offsetMs: (position.offsetMs - from) / speed }));
  }

  const session: MapSession = {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load,
    async simulateWalk() {
      if (state.walking || state.realLocation) return;
      update({ walking: true });
      try {
        await load();
        if (next === walk.length) next = 0;
        const goal = state.demoRoute === null ? destination : undefined;
        for await (const { lat, lng } of walkTrack(leg(), clock)) {
          if (state.realLocation) break;
          const settingOff = next === 0;
          next += 1;
          const stir = !settingOff && (goal === undefined || cellOf({ lat, lng }) === goal);
          if (!enter({ lat, lng }, stir)) continue;
          await save();
          if (stir && goal === undefined) break;
        }
      } finally {
        update({ walking: false });
      }
    },
    answerStir() {
      if (state.stirring !== null) update({ stirring: null });
    },
    async forgetRevealed() {
      if (state.walking) return;
      await load();
      revealer = createRevealer({ revealed: explored });
      next = 0;
      update({ player: state.realLocation ? state.player : startOf(walk), revealed: new Set(explored), stirring: null });
      console.log(`map: forgot the revealed hexes, back to the ${explored.length} explored ones a fresh install starts with`);
      await save();
    },
    async resetWalk() {
      if (state.walking) return;
      await load();
      const seeded = new Set(explored);
      const walked = new Set(track.map(cellOf).filter((cell) => !seeded.has(cell)));
      const before = revealer.revealed();
      revealer = createRevealer({ revealed: before.filter((cell) => !walked.has(cell)) });
      walk = track;
      next = 0;
      update({
        player: state.realLocation ? state.player : startOf(track),
        revealed: new Set(revealer.revealed()),
        stirring: null,
        demoRoute: null,
      });
      console.log(`map: reset the walk, fogging ${before.length - revealer.revealed().length} of its hexes again`);
      await save();
    },
    async revealBoard(cells) {
      if (state.walking) return;
      await load();
      revealer = createRevealer({ revealed: [...revealer.revealed(), ...cells] });
      update({ revealed: new Set(revealer.revealed()) });
      await save();
    },
    async setRealLocation(on) {
      await load();
      if (on === state.realLocation) return;
      update({ realLocation: on, locationError: null });
      await saveRealLocation(on);
      if (on) {
        await follow();
        return;
      }
      unfollow();
      update({ player: positionOf(walk[Math.max(0, next - 1)]) });
    },
    place() {
      const { player, realLocation } = state;
      return { h3: cellOf(player), simulated: !realLocation };
    },
    async chooseRoute(id) {
      if (state.walking) return;
      const route = id === null ? null : routeOf(id);
      if (route === undefined) return;
      await load();
      walk = route?.track ?? track;
      next = 0;
      update(state.realLocation ? { demoRoute: id } : { demoRoute: id, player: startOf(walk), stirring: null });
    },
    async goTo(id) {
      const route = routeOf(id);
      if (!route || state.walking) return;
      await session.setRealLocation(false);
      walk = route.track;
      next = walk.length;
      if (enter(positionOf(walk[walk.length - 1]), false)) await save();
      update({ demoRoute: id, stirring: null });
      console.log(`map: simulated position at ${route.name}, in ${route.destination}`);
    },
  };
  return session;
}
