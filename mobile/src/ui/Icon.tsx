import React from "react";
import { Image, type ColorValue } from "react-native";
import { color as palette, size as sizes } from "./theme";

/** The kit's monoline icons and its sparkle, as alpha masks built by `node tools/ui/icons.mjs` and tinted here. */
const ICONS = {
  journal: require("../../assets/ui/icons/journal.png"),
  look: require("../../assets/ui/icons/look.png"),
  walk: require("../../assets/ui/icons/walk.png"),
  close: require("../../assets/ui/icons/close.png"),
  back: require("../../assets/ui/icons/back.png"),
  next: require("../../assets/ui/icons/next.png"),
  profile: require("../../assets/ui/icons/profile.png"),
  info: require("../../assets/ui/icons/info.png"),
  offlineReady: require("../../assets/ui/icons/offlineReady.png"),
  noSignal: require("../../assets/ui/icons/noSignal.png"),
  develop: require("../../assets/ui/icons/develop.png"),
  retry: require("../../assets/ui/icons/retry.png"),
  hex: require("../../assets/ui/icons/hex.png"),
  check: require("../../assets/ui/icons/check.png"),
  eyeUp: require("../../assets/ui/icons/eyeUp.png"),
  tell: require("../../assets/ui/icons/tell.png"),
  map: require("../../assets/ui/icons/map.png"),
  clock: require("../../assets/ui/icons/clock.png"),
  sparkle: require("../../assets/ui/icons/sparkle.png"),
};

export type IconName = keyof typeof ICONS;

type Props = { name: IconName; size?: number; color?: ColorValue; opacity?: number };

/** A decorative icon: the control around it carries the accessibility label. No camera or shutter glyph exists (P2). */
export function Icon({ name, size = sizes.icon, color = palette.ink, opacity = 1 }: Props) {
  return (
    <Image
      source={ICONS[name]}
      style={{ width: size, height: size, tintColor: color, opacity }}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}
