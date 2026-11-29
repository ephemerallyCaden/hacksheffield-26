import React, { type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Texture } from "./Texture";
import { color } from "./theme";

type Props = {
  /** Graph paper on a page ground (`gridQuiet` on reading pages); sheets, prints and cards have none. */
  ground?: "grid" | "gridQuiet";
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/** Fibre paper: `paper` with the kit's grain, and the graph paper under page content. */
export function Paper({ ground, style, children }: Props) {
  return (
    <View style={[styles.paper, style]}>
      <Texture name="grain" />
      {ground && <Texture name={ground} />}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ paper: { backgroundColor: color.paper } });
