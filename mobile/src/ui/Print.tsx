import React, { type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Figures, UiText } from "./Text";
import { Texture } from "./Texture";
import { color, elevation, motion, radius, space } from "./theme";
import { TIER_BORDER_WIDTH } from "./tier";

const { latent } = motion.develop;
/** The band is cross-hatching at 85% (DESIGN.md → Elevation & Depth). */
const BAND_OPACITY = 0.85;
const BAND = elevation.print.offset;

type Props = {
  /** The image well's side in dp. */
  size: number;
  /** The well's ground: a tier's sky behind a Local, `paperDim` for a snapshot. */
  sky?: string;
  caption?: string;
  /** Figures at the caption's end ("Met · 23:41"). */
  captionEnd?: string;
  /** A Local's tier border colour, drawn at `TIER_BORDER_WIDTH` in place of the ink outline (#63). */
  outline?: string;
  children?: ReactNode;
};

/**
 * The snapshot as a fibre print: an even white border with an inked outline, a cross-hatched band for its shadow, and a
 * caption. The Local stands on the well's floor.
 */
export function Print({ size, sky = color.paperDim, caption, captionEnd, outline, children }: Props) {
  const width = outline === undefined ? elevation.print.outline : TIER_BORDER_WIDTH;
  return (
    <View style={styles.slot}>
      <View style={styles.band}>
        <Texture name="crosshatch" radius={radius.print} opacity={BAND_OPACITY} />
      </View>
      <View style={[styles.print, { padding: space.md - width, borderWidth: width, borderColor: outline ?? color.ink }]}>
        <View style={[styles.well, { width: size, height: size, backgroundColor: sky }]}>{children}</View>
        {(caption || captionEnd) && (
          <View style={styles.caption}>
            {caption && <UiText variant="label">{caption}</UiText>}
            {captionEnd && <Figures variant="caption">{captionEnd}</Figures>}
          </View>
        )}
      </View>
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
  slot: { alignSelf: "center" },
  band: { position: "absolute", top: BAND, left: BAND, right: -BAND, bottom: -BAND },
  print: { borderRadius: radius.print, backgroundColor: color.paperBright },
  well: { overflow: "hidden", alignItems: "center", justifyContent: "flex-end" },
  caption: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: space.sm, paddingTop: 10, paddingHorizontal: 2 },
});
