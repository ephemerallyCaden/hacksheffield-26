import { Atlas, Canvas, FilterMode, Fill, Group, MipmapMode, Skia, rect, type SkImage } from "@shopify/react-native-skia";
import React, { useMemo } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { PixelInk } from "../render/PixelInk";
import type { Sprite } from "./draw";

// Pixel art scales up with nearest-neighbour sampling, never smoothed (MAP-STYLE.md rule 9).
const NEAREST = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };

/** Frames of `image` in one draw call. */
function Sprites({ image, sprites }: { image: SkImage; sprites: Sprite[] }) {
  const { rects, transforms } = useMemo(
    () => ({ rects: sprites.map(({ rect: r }) => rect(r.x, r.y, r.w, r.h)), transforms: sprites.map(({ x, y, scale = 1 }) => Skia.RSXform(scale, 0, x, y)) }),
    [sprites],
  );
  return <Atlas image={image} sprites={rects} transforms={transforms} sampling={NEAREST} />;
}

type MapBoardProps = {
  tiles: SkImage;
  figure: SkImage;
  layers: { behind: Sprite[]; front: Sprite[] };
  player: Sprite;
  background: string;
  /** Screen points per board pixel, and where the board's origin sits on screen. */
  zoom: number;
  offset: { x: number; y: number };
  /** The canvas in dp, the art pixel in dp, and the ink, for the world's post-process (../render/PixelInk). */
  size: { width: number; height: number };
  pixelSize: number;
  ink: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * The hex board from the tile atlas, with the player drawn between the hexes behind it and those in front, pixelated
 * and inked as one world layer.
 */
export function MapBoard({ tiles, figure, layers, player, background, zoom, offset, size, pixelSize, ink, style }: MapBoardProps) {
  return (
    <Canvas style={style} accessibilityLabel="Map of the demo area">
      <Fill color={background} />
      <PixelInk size={size} anchor={offset} pixelSize={pixelSize} ink={ink}>
        <Group transform={[{ translateX: offset.x }, { translateY: offset.y }, { scale: zoom }]}>
          <Sprites image={tiles} sprites={layers.behind} />
          <Sprites image={figure} sprites={[player]} />
          <Sprites image={tiles} sprites={layers.front} />
        </Group>
      </PixelInk>
    </Canvas>
  );
}
