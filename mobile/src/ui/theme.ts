import tokens from "../../../design/ui/tokens.json";

/** The darkroom-print tokens, straight from `design/ui/tokens.json` so the app and the kit can't drift. Sizes are dp. */
export const { color, scheme, tier, space, layout, size, line, radius, elevation } = tokens;

export type TextVariant = keyof typeof tokens.type;

type FontRole = Exclude<keyof typeof tokens.font, "files">;

/** A `Text` style without `fontWeight`: each weight is its own static face, so Android never fakes a bold. */
export type TextTokens = { fontFamily?: string; fontSize: number; lineHeight: number; letterSpacing: number };

/** `cubic-bezier(0.2, 0.8, 0.2, 1)` → `[0.2, 0.8, 0.2, 1]`, the arguments `Easing.bezier` takes. */
function bezier(css: string): [number, number, number, number] {
  const [x1, y1, x2, y2] = (css.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  if ([x1, y1, x2, y2].some((n) => n === undefined || Number.isNaN(n))) throw new Error(`not a cubic-bezier: ${css}`);
  return [x1!, y1!, x2!, y2!];
}

export const motion = {
  duration: tokens.motion.duration,
  easing: { out: bezier(tokens.motion.easing.out), in: bezier(tokens.motion.easing.in) },
  /** The develop's three looks, latent → silver → colour (the motion itself is #40's). */
  develop: tokens.motion.develop,
};

/** A type style; until the UI font has loaded it leaves `fontFamily` unset, so Android draws the system font. */
export function textStyle(variant: TextVariant, fontsLoaded: boolean): TextTokens {
  const spec = tokens.type[variant];
  const style = { fontSize: spec.size, lineHeight: spec.lineHeight, letterSpacing: spec.letterSpacing };
  return fontsLoaded ? { fontFamily: tokens.font[spec.font as FontRole], ...style } : style;
}

/** The family names `useFonts` registers, one per static face. */
export type FontName = keyof typeof tokens.font.files;

/** `#f2ede4` at 0.5 → `rgba(242, 237, 228, 0.5)`, for fades and scrims made from a token colour. */
export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
