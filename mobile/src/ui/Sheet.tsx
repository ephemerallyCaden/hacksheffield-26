import React, { type ReactNode } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { Paper } from "./Paper";
import { Pill } from "./Pill";
import { UiText } from "./Text";
import { TextButton } from "./TextButton";
import { color, elevation, layout, radius, space } from "./theme";
import { useEnter } from "./useMotion";

const RISE = 24;

type Action = { label: string; onPress?: () => void; accessibilityHint?: string };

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
  children?: ReactNode;
};

const sheetShadow = elevation.sheet;

/** The paper sheet docked to the bottom of the screen: over the map, and for every docked dialog. It rises in on arrival. */
export function Sheet({ title, body, icon, secondary, primary, centred = false, children }: Props) {
  const enter = useEnter("base");
  const translateY = enter.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] });
  return (
    <Animated.View style={[styles.dock, { opacity: enter, transform: [{ translateY }] }]} accessibilityLabel={title} accessibilityRole="summary">
      <Paper style={[styles.sheet, title !== undefined && styles.titled]}>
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
          <UiText variant="body" tone="soft" style={[styles.body, centred && styles.centredText]}>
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
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    boxShadow: `0px ${sheetShadow.offsetY}px ${sheetShadow.blur}px ${sheetShadow.color}`,
  },
  sheet: {
    overflow: "hidden",
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: space.lg + space.xs,
    paddingHorizontal: layout.margin,
    paddingBottom: layout.gestureBar + space.lg,
    backgroundColor: color.paper,
  },
  titled: { paddingTop: space.xxl - space.xs },
  icon: { marginBottom: space.md + 2 },
  centre: { alignItems: "center" },
  centredText: { textAlign: "center" },
  body: { marginTop: space.sm },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: space.sm, marginTop: space.xl },
  primary: { flex: 1 },
});
