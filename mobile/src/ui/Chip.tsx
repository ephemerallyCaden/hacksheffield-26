import React from "react";
import { StyleSheet, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { Figures, UiText } from "./Text";
import { color, elevation, radius, space } from "./theme";

/** Chips, tags and the queue dot are outlined at the print's 1.5 dp (DESIGN.md → Shapes). */
const CHIP_LINE = elevation.print.outline;
/** A chip's height, for placing things under it. */
export const CHIP_HEIGHT = 32;

type ChipProps = {
  label: string;
  /** An 18 dp icon, such as `offlineReady`. */
  icon?: IconName;
  /** The develop queue's amber dot instead of an icon ("2 to develop"). */
  queue?: boolean;
  accessibilityLabel?: string;
};

/** One status at a time, floating at the top right of the map or AR: a 32 dp outlined pill, its numerals in mono. Not a control. */
export function Chip({ label, icon, queue = false, accessibilityLabel }: ChipProps) {
  return (
    <View style={styles.chip} accessible accessibilityRole="text" accessibilityLabel={accessibilityLabel ?? label}>
      {icon && <Icon name={icon} size={18} />}
      {queue && <View style={styles.dot} />}
      <Figures variant="chip" numberOfLines={1}>
        {label}
      </Figures>
    </View>
  );
}

/** The only filled label: amber means "just now" ("New", "+1 tier"). */
export function Tag({ label }: { label: string }) {
  return (
    <View style={styles.tag} accessible accessibilityRole="text" accessibilityLabel={label}>
      <UiText variant="tag" tone="onAccent" numberOfLines={1}>
        {label}
      </UiText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs + 2,
    height: CHIP_HEIGHT,
    paddingLeft: space.sm,
    paddingRight: space.md,
    borderRadius: radius.chip,
    borderWidth: CHIP_LINE,
    borderColor: color.ink,
    backgroundColor: color.scrimLight,
  },
  dot: {
    width: 8,
    height: 8,
    marginHorizontal: 4,
    borderRadius: 4,
    backgroundColor: color.accent,
    borderWidth: CHIP_LINE,
    borderColor: color.ink,
  },
  tag: {
    alignSelf: "flex-start",
    height: 22,
    paddingHorizontal: space.sm,
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: CHIP_LINE,
    borderColor: color.ink,
    backgroundColor: color.accent,
  },
});
