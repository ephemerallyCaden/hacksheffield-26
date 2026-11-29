import React from "react";
import { Text, type TextProps } from "react-native";
import { useFontsLoaded } from "./Fonts";
import { color, textStyle, type TextVariant } from "./theme";

/** The text colours a tone names. */
export const toneColor = {
  ink: color.ink,
  soft: color.inkSoft,
  onInk: color.onInk,
  onInkSoft: color.paperDim,
  onAccent: color.onAccent,
};

export type Tone = keyof typeof toneColor;

type Props = TextProps & { variant?: TextVariant; tone?: Tone };

/** Text in one of the kit's type styles; the system font stands in until the UI font loads. */
export function UiText({ variant = "body", tone = "ink", style, maxFontSizeMultiplier = 1.4, ...props }: Props) {
  const fontsLoaded = useFontsLoaded();
  return (
    <Text
      {...props}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[textStyle(variant, fontsLoaded), { color: toneColor[tone], includeFontPadding: false }, style]}
    />
  );
}
