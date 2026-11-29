import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { Vibration } from "react-native";
import type { Sfx } from "./beats";
import { AUDIO_MODE, createFeel } from "./feel";

/** Each sound's bundled file, also `ViroSpatialSound`'s source. Metro bundles a `.wav` only through a static `require`. */
export const SFX_SOURCES: Record<Sfx, number> = {
  "tick.wav": require("../../assets/sfx/tick.wav"),
  "click.wav": require("../../assets/sfx/click.wav"),
  "thump.wav": require("../../assets/sfx/thump.wav"),
  "squeak.wav": require("../../assets/sfx/squeak.wav"),
  "bump.wav": require("../../assets/sfx/bump.wav"),
  "plink.wav": require("../../assets/sfx/plink.wav"),
  "collect.wav": require("../../assets/sfx/collect.wav"),
};

/** A flat sound that hasn't started playing this long after it was asked for counts as unheard. */
const HEARD_MS = 300;

setAudioModeAsync(AUDIO_MODE).catch((error: unknown) => console.warn(`FEEL audio mode failed: ${String(error)}`));

/** One player per sound, loaded up front so a beat never waits for its file. */
const PLAYERS = Object.fromEntries(
  Object.entries(SFX_SOURCES).map(([sound, source]) => [sound, createAudioPlayer(source)]),
) as Record<Sfx, AudioPlayer>;

/**
 * Plays a sound from its start, `rate` times as fast with its pitch following; resolves whether it started playing
 * (expo-audio holds it back in silent mode). The seek isn't awaited: in either order on the main thread the sound
 * plays from 0, including after it has ended.
 */
function playSound(sound: Sfx, rate = 1): Promise<boolean> {
  const player = PLAYERS[sound];
  if (player.playbackRate !== rate) {
    player.shouldCorrectPitch = false;
    player.setPlaybackRate(rate);
  }
  const started = player.playing
    ? Promise.resolve(true)
    : new Promise<boolean>((resolve) => {
        const subscription = player.addListener("playbackStatusUpdate", (status) => {
          if (status.playing) finish(true);
        });
        const timer = setTimeout(() => finish(false), HEARD_MS);
        function finish(wasHeard: boolean) {
          clearTimeout(timer);
          subscription.remove();
          resolve(wasHeard);
        }
      });
  const seeked = player.seekTo(0);
  player.play();
  return Promise.all([started, seeked]).then(([wasHeard]) => wasHeard);
}

/** The app's feel: `Vibration` for the haptics (needs `android.permission.VIBRATE`), expo-audio for the flat sounds. */
export const feel = createFeel({
  vibrate: (pattern) => Vibration.vibrate([...pattern]),
  playSound,
  log: (line) => console.warn(line),
});
