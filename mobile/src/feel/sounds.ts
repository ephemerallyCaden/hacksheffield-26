/** Every sound in `mobile/assets/sfx/` (#479, #497). This module doesn't import react-native, so it runs under Node. */
export const SOUND_FILES = [] as const;

export type Sound = string;

/** What a press plays (#497): `pill` and `disc` for the big controls, `key` for the small round ones. */
export function pressSound(kind: "pill" | "disc" | "key"): Sound {
  void kind;
  throw new Error("not implemented");
}

/** A footstep for the map's `terrain` under the player. */
export function footstepFor(terrain: string): Sound {
  void terrain;
  throw new Error("not implemented");
}

/** A Local's voice on its pop-out: its own by model id, else its family's, else none. */
export function voiceFor(localId: string, family?: string): Sound | null {
  void localId;
  void family;
  throw new Error("not implemented");
}
