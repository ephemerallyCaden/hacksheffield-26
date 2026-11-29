import React from "react";
import { Image, type ColorValue } from "react-native";
import { ICON_FILES } from "./icon-files";
import { color as palette, size as sizes } from "./theme";

/** A kit icon or the sparkle: alpha masks built by `node tools/ui/icons.mjs` and tinted here. */
export type IconName = keyof typeof ICON_FILES;

type Props = {
  name: IconName;
  size?: number;
  color?: ColorValue;
  opacity?: number;
  /** The word an icon stands in for, read with the text around it (the Waypoints star); without it, it's decorative. */
  accessibilityLabel?: string;
};

/** A decorative icon: the control around it carries the accessibility label. No camera or shutter glyph exists (P2). */
export function Icon({ name, size = sizes.icon, color = palette.ink, opacity = 1, accessibilityLabel }: Props) {
  return (
    <Image
      source={ICON_FILES[name]}
      style={{ width: size, height: size, tintColor: color, opacity }}
      accessible={false}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? "auto" : "no"}
    />
  );
}
