import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { Vibration } from "react-native";
import type { Sfx } from "./beats";
import { AUDIO_MODE, createFeel } from "./feel";

/** Each sound's bundled file, also `ViroSpatialSound`'s source. Metro bundles a `.wav` only through a static `require`. */
export const SFX_SOURCES: Record<Sfx, number> = {
  "already-met.wav": require("../../assets/sfx/already-met.wav"),
  "amb-brook.wav": require("../../assets/sfx/amb-brook.wav"),
  "amb-park.wav": require("../../assets/sfx/amb-park.wav"),
  "amb-town.wav": require("../../assets/sfx/amb-town.wav"),
  "bump.wav": require("../../assets/sfx/bump.wav"),
  "charted.wav": require("../../assets/sfx/charted.wav"),
  "click.wav": require("../../assets/sfx/click.wav"),
  "collect.wav": require("../../assets/sfx/collect.wav"),
  "developed.wav": require("../../assets/sfx/developed.wav"),
  "error.wav": require("../../assets/sfx/error.wav"),
  "footstep-cobble.wav": require("../../assets/sfx/footstep-cobble.wav"),
  "footstep-grass.wav": require("../../assets/sfx/footstep-grass.wav"),
  "hint-sparkle.wav": require("../../assets/sfx/hint-sparkle.wav"),
  "marker-appear.wav": require("../../assets/sfx/marker-appear.wav"),
  "miss.wav": require("../../assets/sfx/miss.wav"),
  "plink.wav": require("../../assets/sfx/plink.wav"),
  "reveal.wav": require("../../assets/sfx/reveal.wav"),
  "rustle.wav": require("../../assets/sfx/rustle.wav"),
  "saved.wav": require("../../assets/sfx/saved.wav"),
  "sheet-close.wav": require("../../assets/sfx/sheet-close.wav"),
  "sheet-open.wav": require("../../assets/sfx/sheet-open.wav"),
  "squeak.wav": require("../../assets/sfx/squeak.wav"),
  "stirs.wav": require("../../assets/sfx/stirs.wav"),
  "tap.wav": require("../../assets/sfx/tap.wav"),
  "thump.wav": require("../../assets/sfx/thump.wav"),
  "tick.wav": require("../../assets/sfx/tick.wav"),
  "tracking-lost.wav": require("../../assets/sfx/tracking-lost.wav"),
  "voice-cat.wav": require("../../assets/sfx/voice-cat.wav"),
  "voice-cathedral-angel.wav": require("../../assets/sfx/voice-cathedral-angel.wav"),
  "voice-cathedral-golem.wav": require("../../assets/sfx/voice-cathedral-golem.wav"),
  "voice-christmas-lights.wav": require("../../assets/sfx/voice-christmas-lights.wav"),
  "voice-flower-plant.wav": require("../../assets/sfx/voice-flower-plant.wav"),
  "voice-grindylow.wav": require("../../assets/sfx/voice-grindylow.wav"),
  "voice-oddity.wav": require("../../assets/sfx/voice-oddity.wav"),
  "voice-potted-plant.wav": require("../../assets/sfx/voice-potted-plant.wav"),
  "voice-rubber-duck.wav": require("../../assets/sfx/voice-rubber-duck.wav"),
  "voice-street-furniture.wav": require("../../assets/sfx/voice-street-furniture.wav"),
  "voice-street-piano.wav": require("../../assets/sfx/voice-street-piano.wav"),
  "voice-traffic-cone.wav": require("../../assets/sfx/voice-traffic-cone.wav"),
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
