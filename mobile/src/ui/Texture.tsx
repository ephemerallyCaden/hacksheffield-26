import React from "react";
import { Image, StyleSheet, View } from "react-native";

/** The kit's paper textures (`tokens.texture`), copied by `node tools/ui/icons.mjs`: each tiles at its own dp size. */
const TILES = {
  grain: require("../../assets/ui/grain.png"),
  grid: require("../../assets/ui/grid.png"),
  gridQuiet: require("../../assets/ui/grid-quiet.png"),
  hatch: require("../../assets/ui/hatch.png"),
  crosshatch: require("../../assets/ui/crosshatch.png"),
};

type TextureName = keyof typeof TILES;

/** A texture tiled over its parent, never scaled. With `radius` it is clipped to the parent's rounded corners. */
export function Texture({ name, radius, opacity }: { name: TextureName; radius?: number; opacity?: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, radius !== undefined && { borderRadius: radius, overflow: "hidden" }, { opacity }]} pointerEvents="none">
      <Image source={TILES[name]} resizeMode="repeat" style={styles.tile} accessible={false} importantForAccessibility="no" />
    </View>
  );
}

const styles = StyleSheet.create({ tile: { width: "100%", height: "100%" } });
