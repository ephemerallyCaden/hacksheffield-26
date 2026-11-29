import tokens from "../../../design/ui/tokens.json";

export type TextVariant = keyof typeof tokens.type;

export type TextTokens = { fontFamily?: string; fontSize: number; lineHeight: number; letterSpacing: number };

export const color = {} as typeof tokens.color;
export const scheme = {} as typeof tokens.scheme;
export const tier = {} as typeof tokens.tier;
export const space = {} as typeof tokens.space;
export const layout = {} as typeof tokens.layout;
export const size = {} as typeof tokens.size;
export const line = {} as typeof tokens.line;
export const radius = {} as typeof tokens.radius;
export const elevation = {} as typeof tokens.elevation;
export const motion = { duration: {}, easing: {} } as {
  duration: typeof tokens.motion.duration;
  easing: { out: number[]; in: number[] };
};

export function textStyle(_variant: TextVariant, _fontsLoaded: boolean): TextTokens {
  throw new Error("not implemented");
}
