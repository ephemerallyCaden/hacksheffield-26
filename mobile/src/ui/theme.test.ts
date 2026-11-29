import { describe, expect, it } from "vitest";
import tokens from "../../../design/ui/tokens.json";
import { color, elevation, layout, line, motion, radius, scheme, size, space, textStyle, tier, type TextVariant } from "./theme";

const bezier = (css: string) => css.match(/-?\d*\.?\d+/g)?.map(Number);

describe("the darkroom-print theme (#39)", () => {
  it("exports the colours, type, spacing, radii and motion tokens from design/ui/tokens.json", () => {
    expect(color).toEqual(tokens.color);
    expect(scheme).toEqual(tokens.scheme);
    expect(tier).toEqual(tokens.tier);
    expect(space).toEqual(tokens.space);
    expect(layout).toEqual(tokens.layout);
    expect(size).toEqual(tokens.size);
    expect(line).toEqual(tokens.line);
    expect(radius).toEqual(tokens.radius);
    expect(elevation).toEqual(tokens.elevation);
    expect(motion.duration).toEqual(tokens.motion.duration);
    expect(motion.easing.out).toEqual(bezier(tokens.motion.easing.out));
    expect(motion.easing.in).toEqual(bezier(tokens.motion.easing.in));

    const variants = Object.keys(tokens.type) as TextVariant[];
    expect(variants.length).toBeGreaterThan(0);
    for (const variant of variants) {
      const spec = tokens.type[variant];
      expect(textStyle(variant, true)).toEqual({
        fontFamily: tokens.font[spec.font as keyof typeof tokens.font],
        fontSize: spec.size,
        lineHeight: spec.lineHeight,
        letterSpacing: spec.letterSpacing,
      });
    }
  });
});
