import type { IconName } from "./Icon";
import type { MapChrome } from "./map-chrome";

/** The map sheet's round primary (#486): what it shows, whether it's the amber "wake", and what it opens. */
export type PrimaryDisc = { icon: IconName; label: string; awake: boolean; opens: "ar" };

/** The primary disc for the sheet's state: AR, the real app's main action; the amber Open AR when something stirs. */
export function primaryDisc(sheet: MapChrome["sheet"]): PrimaryDisc {
  return sheet === "stirs"
    ? { icon: "look", label: "Open AR", awake: true, opens: "ar" }
    : { icon: "look", label: "AR", awake: false, opens: "ar" };
}
