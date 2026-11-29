/** Every sound in `mobile/assets/sfx/`: ElevenLabs recordings (#479, #497). This module doesn't import react-native, so it
 * runs under Node. */
export const SOUND_FILES = [
  "already-met.wav",
  "amb-brook.wav",
  "amb-park.wav",
  "amb-town.wav",
  "bump.wav",
  "charted.wav",
  "click.wav",
  "collect.wav",
  "developed.wav",
  "error.wav",
  "footstep-cobble.wav",
  "footstep-grass.wav",
  "hint-sparkle.wav",
  "marker-appear.wav",
  "miss.wav",
  "plink.wav",
  "reveal.wav",
  "rustle.wav",
  "saved.wav",
  "sheet-close.wav",
  "sheet-open.wav",
  "squeak.wav",
  "stirs.wav",
  "tap.wav",
  "thump.wav",
  "tick.wav",
  "tracking-lost.wav",
  "voice-cat.wav",
  "voice-cathedral-angel.wav",
  "voice-cathedral-golem.wav",
  "voice-christmas-lights.wav",
  "voice-flower-plant.wav",
  "voice-grindylow.wav",
  "voice-oddity.wav",
  "voice-potted-plant.wav",
  "voice-rubber-duck.wav",
  "voice-street-furniture.wav",
  "voice-street-piano.wav",
  "voice-traffic-cone.wav",
] as const;

/** One of the shipped sounds. */
export type Sound = (typeof SOUND_FILES)[number];

/** The Locals with a voice of their own, by model id; a Local without one borrows its family's, if that has one. */
const VOICES = new Set<string>(["cat", "cathedral-angel", "cathedral-golem", "christmas-lights", "flower-plant", "grindylow", "oddity", "potted-plant", "rubber-duck", "street-furniture", "street-piano", "traffic-cone"]);

/** What a press plays (#497): `pill` and `disc` for the big controls, `key` for the small round ones. */
export function pressSound(kind: "pill" | "disc" | "key"): Sound {
  return kind === "key" ? "tap.wav" : "click.wav";
}

/** A footstep for the map's `terrain` under the player: cobbles in town, grass everywhere else. */
export function footstepFor(terrain: string): Sound {
  return terrain === "town" ? "footstep-cobble.wav" : "footstep-grass.wav";
}

/** A Local's voice on its pop-out: its own by model id, else its family's, else none. */
export function voiceFor(localId: string, family?: string): Sound | null {
  const id = VOICES.has(localId) ? localId : family && VOICES.has(family) ? family : null;
  return id ? (`voice-${id}.wav` as Sound) : null;
}
