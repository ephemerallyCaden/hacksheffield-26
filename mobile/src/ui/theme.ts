import tokens from "../../../design/ui/tokens.json";

/** The darkroom-print tokens, straight from `design/ui/tokens.json` so the app and the kit can't drift. Sizes are dp. */
export const { color, scheme, tier, space, layout, size, line, radius, elevation } = tokens;

type FontRole = Exclude<keyof typeof tokens.font, "files">;
type TypeSpec = { font: string; size: number; lineHeight: number; letterSpacing: number };

/**
 * The control and chrome steps `design/ui/kit/ui.css` uses that `tokens.type` doesn't name yet: pill and hint labels,
 * the large pill and the HUD title, the disc and snackbar labels, the app bar's title, tags and the HUD's level figure.
 */
const kitType = {
  control: { font: "textBold", size: 17, lineHeight: 22, letterSpacing: 0.2 },
  controlLarge: { font: "textBold", size: 19, lineHeight: 24, letterSpacing: 0.2 },
  controlSmall: { font: "textBold", size: 16, lineHeight: 20, letterSpacing: 0 },
  pageTitle: { font: "textBold", size: 24, lineHeight: 30, letterSpacing: -0.2 },
  tag: { font: "textBold", size: 13, lineHeight: 16, letterSpacing: 0 },
  level: { font: "figure", size: 17, lineHeight: 20, letterSpacing: 0 },
} satisfies Record<string, TypeSpec>;

/** A type style from `tokens.type`. */
export type TextVariant = keyof typeof tokens.type;

/** Any style `textStyle` draws: the tokens' and the kit's. */
export type TypeStyle = TextVariant | keyof typeof kitType;

const typeSpecs: Record<TypeStyle, TypeSpec> = { ...tokens.type, ...kitType };

/** A `Text` style without `fontWeight`: each weight is its own static face, so Android never fakes a bold. */
type TextTokens = { fontFamily?: string; fontSize: number; lineHeight: number; letterSpacing: number };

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
export function textStyle(variant: TypeStyle, fontsLoaded: boolean): TextTokens {
  const spec = typeSpecs[variant];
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

const boxShadow = ({ offsetY, blur, color: tint }: { offsetY: number; blur: number; color: string }) => `0px ${offsetY}px ${blur}px ${tint}`;

/** The two soft shadows as `boxShadow` values: the sheet's, cast upward, and a print's or snackbar's. */
export const shadow = { sheet: boxShadow(elevation.sheet), print: boxShadow(elevation.print) };
