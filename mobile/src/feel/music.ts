import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { AppState } from "react-native";
import { crossfade, duck, nextBarAt } from "./music-time";

/**
 * The game's music (#479): the `map` and `ar` loops, one adaptive song at 84 BPM, and the `develop` swell, as OGG Vorbis
 * (Metro bundles .ogg through metro.config.mjs). Until the generated tracks land, mobile/assets/music/ holds silent
 * quarter-second placeholders of the same names. The flat sounds' audio
 * mode (`AUDIO_MODE`, set in device.ts) holds for these too: they mix with other apps and stay quiet in silent mode
 * (#288). Everything is fire-and-forget: a failure is logged and never holds up the find flow (C2).
 */
const SOURCES = {
  map: require("../../assets/music/map.ogg"),
  ar: require("../../assets/music/ar.ogg"),
  develop: require("../../assets/music/develop.ogg"),
};

/** The loop each route plays. */
export type Loop = "map" | "ar";

/** How often the fades and the duck step their volume. */
const STEP_MS = 50;

const log = (what: string, error: unknown) => console.warn(`MUSIC ${what} failed: ${String(error)}`);

function attempt(what: string, run: () => void) {
  try {
    run();
  } catch (error) {
    log(what, error);
  }
}

function create(): { route: (loop: Loop) => void; develop: () => void } {
  let players: Record<keyof typeof SOURCES, AudioPlayer> | null = null;
  try {
    players = {
      map: createAudioPlayer(SOURCES.map),
      ar: createAudioPlayer(SOURCES.ar),
      develop: createAudioPlayer(SOURCES.develop),
    };
    players.map.loop = true;
    players.ar.loop = true;
  } catch (error) {
    log("loading", error);
  }

  const start = Date.now();
  let current: Loop | null = null;
  let fade: { from: Loop | null; to: Loop; at: number } | null = null;
  let swellAt: number | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let active = AppState.currentState === "active";

  /** Sets each loop's volume for the fade and the duck now; stops the clock once nothing moves. */
  const tick = () => {
    if (!players) return;
    const now = Date.now();
    const ducked = swellAt === null ? 1 : duck(now - swellAt);
    if (swellAt !== null && now - swellAt > 10_000) swellAt = null;
    const levels: Record<Loop, number> = { map: 0, ar: 0 };
    if (fade) {
      const { from, to } = crossfade(now, fade.at);
      if (fade.from) levels[fade.from] = from;
      levels[fade.to] = to;
      if (to === 1) {
        const old = fade.from;
        if (old) attempt(`pausing ${old}`, () => players![old].pause());
        fade = null;
      }
    } else if (current) {
      levels[current] = 1;
    }
    for (const loop of ["map", "ar"] as const) attempt(`volume of ${loop}`, () => (players![loop].volume = levels[loop] * ducked));
    if (!fade && swellAt === null && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
  const run = () => {
    if (!timer) timer = setInterval(tick, STEP_MS);
    tick();
  };

  AppState.addEventListener("change", (state) => {
    const nowActive = state === "active";
    if (nowActive === active || !players) return;
    active = nowActive;
    for (const loop of ["map", "ar"] as const) {
      if (loop !== current && loop !== fade?.from) continue;
      attempt(`${active ? "resuming" : "pausing"} ${loop}`, () => (active ? players![loop].play() : players![loop].pause()));
    }
    if (!active) attempt("pausing the swell", () => players!.develop.pause());
  });

  return {
    /** Moves the music to `loop`: it starts there on the first call, then crossfades from the next bar line. */
    route(loop) {
      if (!players || loop === current) return;
      const from = current;
      current = loop;
      const at = from === null ? Date.now() : nextBarAt(Date.now(), start);
      fade = { from, to: loop, at };
      attempt(`starting ${loop}`, () => {
        players![loop].volume = 0;
        if (active) players![loop].play();
      });
      run();
    },
    /** The develop swell from now, with the loop ducked under it; it blooms about 6 s in, on the pop-out. */
    develop() {
      if (!players) return;
      swellAt = Date.now();
      attempt("the swell", () => {
        void players!.develop.seekTo(0);
        if (active) players!.develop.play();
      });
      run();
    },
  };
}

export const music = create();
