import React, { useMemo, type ReactNode } from "react";
import { Animated, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Icon, type IconName } from "./Icon";
import { Ink, useBoxSize } from "./Ink";
import { inkTopEdge } from "./wobble";
import { Paper } from "./Paper";
import { Pill } from "./Pill";
import { UiText } from "./Text";
import { TextButton } from "./TextButton";
import { useInsets } from "./insets";
import { color, elevation, layout, radius, space } from "./theme";
import { useEnter } from "./useMotion";

const RISE = 24;
const EDGE = elevation.sheet.line;
/** The edge's band reaches down the corners to the sides. */
const EDGE_DEPTH = radius.sheet + EDGE;

type Action = { label: string; onPress?: () => void; accessibilityHint?: string; disabled?: boolean };

type Props = {
  title?: string;
  body?: string;
  /** A 28 dp icon above the title. */
  icon?: IconName;
  /** A quiet text button on the left and the one ink pill on the right. */
  secondary?: Action;
  primary?: Action;
  /** Centred copy, as on the map; dialogs over AR or the journal align left. */
  centred?: boolean;
  /** A notice that sits just above the sheet, whatever its height, such as a snackbar. */
  above?: ReactNode;
  /** Where the sheet lands on screen. */
  onLayout?: (event: LayoutChangeEvent) => void;
  children?: ReactNode;
};

/**
 * The paper sheet docked to the bottom of the screen: over the map, and for every docked dialog. A plain-paper cut-out
 * with a hand-inked top edge and no shadow. It rises in on arrival.
 */
export function Sheet({ title, body, icon, secondary, primary, centred = false, above, onLayout, children }: Props) {
  const enter = useEnter("base");
  const translateY = enter.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] });
  const { bottom } = useInsets();
  const [box, onBoxLayout] = useBoxSize();
  const width = box?.width;
  const edge = useMemo(() => (width === undefined ? undefined : [{ d: inkTopEdge(width, radius.sheet, EDGE), color: color.ink }]), [width]);
  return (
    <Animated.View
      style={[styles.dock, { opacity: enter, transform: [{ translateY }] }]}
      onLayout={(event) => {
        onBoxLayout(event);
        onLayout?.(event);
      }}
      accessibilityLabel={title}
      accessibilityRole="summary"
    >
      <Paper style={[styles.sheet, title !== undefined && styles.titled, { paddingBottom: bottom + space.lg }]}>
        {icon && (
          <View style={[styles.icon, centred && styles.centre]}>
            <Icon name={icon} size={28} />
          </View>
        )}
        {title && (
          <UiText variant="headline" accessibilityRole="header" style={centred && styles.centredText}>
            {title}
          </UiText>
        )}
        {body && (
          <UiText variant="body" style={[styles.body, centred && styles.centredText]}>
            {body}
          </UiText>
        )}
        {children}
        {(secondary || primary) && (
          <View style={styles.actions}>
            {secondary && <TextButton {...secondary} />}
            {primary && <Pill {...primary} style={styles.primary} />}
          </View>
        )}
      </Paper>
      {width !== undefined && edge && <Ink width={width} height={EDGE_DEPTH} paths={edge} />}
      {above && <View style={styles.above}>{above}</View>}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    overflow: "hidden",
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: space.lg + space.xs,
    paddingHorizontal: layout.margin,
    backgroundColor: color.paper,
  },
  titled: { paddingTop: space.xxl - space.xs },
  icon: { marginBottom: space.md + 2 },
  centre: { alignItems: "center" },
  centredText: { textAlign: "center" },
  body: { marginTop: space.sm },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: space.sm, marginTop: space.xl },
  primary: { flex: 1 },
  above: { position: "absolute", left: space.md, right: space.md, bottom: "100%", marginBottom: space.md },
});
