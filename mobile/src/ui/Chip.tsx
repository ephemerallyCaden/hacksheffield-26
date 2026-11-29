import React from "react";
import { StyleSheet, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { UiText } from "./Text";
import { color, line, radius, space } from "./theme";

type ChipProps = {
  label: string;
  /** An 18 dp icon, such as `offlineReady`. */
  icon?: IconName;
  /** The develop queue's amber dot instead of an icon ("2 to develop"). */
  queue?: boolean;
  accessibilityLabel?: string;
};

/** One status at a time, floating at the top right of the map or AR: a 32 dp pill of figures. Not a control. */
export function Chip({ label, icon, queue = false, accessibilityLabel }: ChipProps) {
  return (
    <View style={styles.chip} accessible accessibilityRole="text" accessibilityLabel={accessibilityLabel ?? label}>
      {icon && <Icon name={icon} size={18} />}
      {queue && <View style={styles.dot} />}
      <UiText variant="figureSmall" numberOfLines={1}>
        {label}
      </UiText>
    </View>
  );
}

/** The only filled label: amber means "just now" ("New", "+1 tier"). */
export function Tag({ label }: { label: string }) {
  return (
    <View style={styles.tag} accessible accessibilityRole="text" accessibilityLabel={label}>
      <UiText variant="title" tone="onAccent" style={styles.tagText} numberOfLines={1}>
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
    height: 32,
    paddingLeft: space.sm,
    paddingRight: space.md,
    borderRadius: radius.chip,
    borderWidth: line.hair,
    borderColor: color.ink,
    backgroundColor: color.scrimLight,
  },
  dot: {
    width: 8,
    height: 8,
    marginHorizontal: 4,
    borderRadius: 4,
    backgroundColor: color.accent,
    borderWidth: 1.5,
    borderColor: color.ink,
  },
  tag: {
    alignSelf: "flex-start",
    height: 22,
    paddingHorizontal: space.sm,
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: color.ink,
    backgroundColor: color.accent,
  },
  tagText: { fontSize: 13, lineHeight: 16 },
});
