import React, { useMemo } from "react";
import { StyleSheet, Text, type TextProps } from "react-native";
import { figureRuns } from "./figures";
import { useFontsLoaded } from "./Fonts";
import { color, textStyle, type TypeStyle } from "./theme";

/** The text colours a tone names. All text is full ink; `pencil` is for disabled labels only. */
export const toneColor = {
  ink: color.ink,
  pencil: color.inkSoft,
  onInk: color.onInk,
  onAccent: color.onAccent,
  accent: color.accent,
};

export type Tone = keyof typeof toneColor;

type Props = TextProps & { variant?: TypeStyle; tone?: Tone };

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

/** Words in the text face with their numerals in tabular mono at the same size ("**224 / 350** XP", "Met · **23:41**"). */
export function Figures({ children, ...props }: Omit<Props, "children"> & { children: string }) {
  const figure = useFontsLoaded() ? figureStyles.loaded : figureStyles.system;
  const runs = useMemo(() => figureRuns(children), [children]);
  return (
    <UiText {...props}>
      {runs.map((run, i) =>
        run.figure ? (
          <Text key={i} style={figure}>
            {run.text}
          </Text>
        ) : (
          run.text
        ),
      )}
    </UiText>
  );
}

const figureStyles = StyleSheet.create({
  loaded: { fontFamily: textStyle("figure", true).fontFamily, fontVariant: ["tabular-nums"] },
  system: { fontVariant: ["tabular-nums"] },
});
