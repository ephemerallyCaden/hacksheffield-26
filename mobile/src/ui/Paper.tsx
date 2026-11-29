import React, { type ReactNode } from "react";
import { ImageBackground, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { color } from "./theme";

const GRAIN = require("../../assets/ui/grain.png");

/** The fibre-paper ground of every page and sheet: `paper` with the kit's grain tiled at 256 dp. */
export function Paper({ style, children }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return (
    <ImageBackground source={GRAIN} resizeMode="repeat" style={[styles.paper, style]}>
      {children}
    </ImageBackground>
  );
}

const styles = StyleSheet.create({ paper: { backgroundColor: color.paper } });
