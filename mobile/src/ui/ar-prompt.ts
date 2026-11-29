/** AR's hint pill (a title and a line under it) and the Interact pill's label. */
export type ArPrompt = { title: string; detail: string; interact: string };

/** What AR tells the player, from how many "!" markers are placed and whether one is in view (`interactEnabled`, #20). */
export function arPrompt({ markers, interactEnabled }: { markers: number; interactEnabled: boolean }): ArPrompt {
  if (interactEnabled) return { title: "A Local is in view", detail: "Press Interact", interact: "Interact" };
  const interact = "No Local in view";
  if (markers === 0) return { title: "Looking for Locals…", detail: "Move the phone slowly around you", interact };
  if (markers === 1) return { title: "Point at a !", detail: "1 stirs here · centre it in the brackets", interact };
  return { title: "Point at a !", detail: `${markers} stir here · centre one in the brackets`, interact };
}
