import { createIcon, ellipse, hex, intersect, minus, poly, rect, rotate, stroke, union } from "./pixels.mjs";

// Each design draws a gold hex medal with an emblem on the family's colour.

/** A family badge: an ink-edged gold hex rim round an inset field of `field`, with `emblem(icon)` drawn on it. */
function badge(palette, field, emblem) {
  const icon = createIcon(palette);
  const outer = hex(16, 16, 13.5, 15.2);
  const inner = hex(16, 16, 10.2, 11.6);
  icon.fill(minus(outer, inner), "yellow", { form: icon.form({ light: 1, shade: 1 }) });
  icon.fill(inner, field, { form: icon.form({ outline: true, flip: true, light: 1, shade: 1 }) });
  emblem(icon);
  return icon;
}

export const DESIGNS = {
  // Family badges (id `${family}-badge`, as src/server/loot.ts names them)
  "street-furniture-badge"(palette) {
    return badge(palette, "navy", (icon) => {
      const cone = poly([[14.5, 6], [17.5, 6], [21, 22], [11, 22]]);
      const body = icon.fill(cone, "orange", { form: icon.form({ outline: true, light: 1, shade: 1 }) });
      icon.fill(intersect(cone, union(rect(0, 10.5, 32, 13), rect(0, 16, 32, 18.5))), "white", { form: body });
      icon.fill(rect(9, 21.5, 23, 25), "orange", { form: icon.form({ outline: true, light: 1, shade: 1 }) });
    });
  },
  "oddity-badge"(palette) {
    return badge(palette, "purple", (icon) => {
      const curl = [[11.5, 11.5], [12.5, 8.5], [16, 7], [19.5, 8.5], [20.5, 11.5], [19, 14], [16, 16], [16, 19]];
      icon.fill(union(stroke(curl, 1.7), rect(14, 22, 18, 26)), "yellow", { form: icon.form({ outline: true, light: 1, shade: 1 }) });
    });
  },
  "flower-plant-badge"(palette) {
    return badge(palette, "green", (icon) => {
      const petals = [0, 72, 144, 216, 288].map((a) => rotate(ellipse(16, 10.5, 3.2, 4.6), 16, 16, a));
      icon.fill(union(...petals), "white", { form: icon.form({ outline: true, light: 1, shade: 1 }) });
      icon.fill(ellipse(16, 16, 3.3), "yellow", { form: icon.form({ outline: true, shading: "sphere" }) });
    });
  },
};
