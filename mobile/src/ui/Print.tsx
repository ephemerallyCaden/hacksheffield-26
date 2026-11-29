import React, { type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { UiText } from "./Text";
import { color, elevation, motion, radius, space } from "./theme";

const { latent } = motion.develop;
const print = elevation.print;

type Props = {
  /** The image well's side in dp. */
  size: number;
  /** The well's ground: a tier's sky behind a Local, `paperDim` for a snapshot. */
  sky?: string;
  caption?: string;
  /** Figures at the caption's end ("Met · 23:41"). */
  captionEnd?: string;
  children?: ReactNode;
};

/** The snapshot as a fibre print: an even white border, a soft shadow, a caption. The Local stands on the well's floor. */
export function Print({ size, sky = color.paperDim, caption, captionEnd, children }: Props) {
  return (
    <View style={styles.print}>
      <View style={[styles.well, { width: size, height: size, backgroundColor: sky }]}>{children}</View>
      {(caption || captionEnd) && (
        <View style={styles.caption}>
          {caption && <UiText variant="label">{caption}</UiText>}
          {captionEnd && <UiText variant="figureSmall" tone="soft">{captionEnd}</UiText>}
        </View>
      )}
    </View>
  );
}

/** A latent image, barely there: how a saved, undeveloped snapshot looks (`motion.develop.latent`). */
export function Latent({ children }: { children: ReactNode }) {
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: latent.opacity,
          filter: [{ grayscale: latent.grayscale }, { contrast: latent.contrast }, { brightness: latent.brightness }],
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  print: {
    alignSelf: "center",
    padding: space.md,
    borderRadius: radius.print,
    backgroundColor: color.paperBright,
    boxShadow: `0px ${print.offsetY}px ${print.blur}px ${print.color}`,
  },
  well: { overflow: "hidden", alignItems: "center", justifyContent: "flex-end" },
  caption: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: space.sm, paddingTop: 10, paddingHorizontal: 2 },
});
