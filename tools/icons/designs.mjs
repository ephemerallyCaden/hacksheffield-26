import { createIcon, ellipse, hex, intersect, minus, poly, rect, ring, rotate, stroke, union } from "./pixels.mjs";

// One function per icon, keyed by the icon's file name (without .png). Loot items are free-standing objects; family
// badges are a gold hex medal with an emblem on the family's colour.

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
  // Kerbkin loot
  "hi-vis-sash"(palette) {
    const icon = createIcon(palette);
    const along = (shape) => rotate(shape, 17.5, 10.5, -45);
    const tails = union(
      minus(stroke([[9, 20], [6.5, 27.5]], 2.6), poly([[3, 31], [10, 31], [6.5, 27.2]])),
      minus(stroke([[10.5, 20], [14.5, 27]], 2.6), poly([[11, 31], [18, 30], [14.5, 26.5]])),
    );
    icon.fill(tails, "orange", { form: icon.form({ light: 1, shade: 1 }) });
    const strap = icon.fill(along(rect(6.5, 6, 28.5, 15)), "orange", { form: icon.form({ outline: true, light: 2, shade: 1 }) });
    icon.fill(along(rect(6.5, 9.5, 28.5, 11.5)), "white", { form: strap });
    icon.fill(rotate(rect(6, 16, 12, 22), 9, 19, 45), "yellow", { form: icon.form({ outline: true, light: 1, shade: 1 }) });
    return icon;
  },
  "lamp-oil"(palette) {
    const icon = createIcon(palette);
    const bulb = union(ellipse(16, 20.5, 10, 9.5), rect(12.5, 6, 19.5, 13));
    const glass = icon.fill(bulb, "sky", { form: icon.form({ shading: "sphere" }) });
    icon.fill(intersect(bulb, rect(0, 17, 32, 32)), "yellow", { form: glass });
    icon.fill(intersect(bulb, rect(0, 17, 32, 18.5), rect(7, 0, 25, 32)), "yellow", { form: glass, tone: "light" });
    icon.fill(union(rect(19, 11, 21, 15), rect(21, 13, 23, 15)), null, { form: null, colour: "white-light" });
    icon.fill(rect(11, 5, 21, 7.5), "sky", { form: icon.form({ light: 1, shade: 1 }) });
    icon.fill(union(rect(13, 1.5, 19, 5), rect(12.5, 2.5, 19.5, 5)), "rust", { form: icon.form({ outline: true, light: 1, shade: 1 }) });
    icon.fill(poly([[16, 20], [19, 24.5], [18, 27], [14, 27], [13, 24.5]]), "red", { form: icon.form({ outline: true, light: 1, shade: 1 }) });
    return icon;
  },
  "bollard-cap"(palette) {
    const icon = createIcon(palette);
    icon.fill(intersect(ellipse(16, 18, 12, 12.5), rect(0, 0, 32, 18)), "navy", { form: icon.form({ shading: "sphere" }) });
    icon.fill(ellipse(16, 5, 3, 2.6), "yellow", { form: icon.form({ outline: true, shading: "sphere" }) });
    icon.fill(rect(3, 18, 29, 23), "yellow", { form: icon.form({ outline: true, light: 1, shade: 1 }) });
    icon.fill(rect(5, 23, 27, 28), "navy", { form: icon.form({ outline: true, light: 1, shade: 2 }) });
    icon.fill(union(rect(20, 9, 22, 13), rect(18, 9, 22, 11)), null, { form: null, colour: "navy-light" });
    return icon;
  },

  // Oddling loot
  "lost-button"(palette) {
    const icon = createIcon(palette);
    icon.fill(ellipse(16, 16, 13.5), "pink", { form: icon.form({ light: 2, shade: 2 }) });
    const dish = icon.fill(ellipse(16, 16, 9.5), "pink", { form: icon.form({ flip: true, light: 1, shade: 2 }) });
    for (const [x, y] of [[12.5, 12.5], [19.5, 12.5], [12.5, 19.5], [19.5, 19.5]]) {
      icon.fill(rect(x - 2, y - 2, x + 2, y + 2), null, { form: dish, colour: "pink-shade" });
    }
    icon.fill(union(stroke([[13, 13], [19, 19]], 1.1), stroke([[19, 13], [13, 19]], 1.1)), "cream", { form: icon.form({ outline: true, shading: "flat" }) });
    return icon;
  },
  "odd-sock"(palette) {
    const icon = createIcon(palette);
    const sock = union(rect(8, 6, 19.5, 22), ellipse(13.75, 22, 5.75, 6), stroke([[14, 23], [24.5, 23]], 5));
    const body = icon.fill(sock, "purple");
    icon.fill(intersect(sock, union(rect(0, 10, 32, 12.5), rect(0, 15, 32, 17.5))), "pink", { form: body });
    icon.fill(intersect(sock, ellipse(28, 23, 5.5, 7)), "pink", { form: body });
    icon.fill(rect(6.5, 2, 21, 7.5), "cream", { form: icon.form({ outline: true, light: 1, shade: 2 }) });
    return icon;
  },
  "mystery-key"(palette) {
    const icon = createIcon(palette);
    const tilt = (shape) => rotate(shape, 16, 16, 45);
    const key = union(
      ring(6.5, 16, 6.8, 3.2),
      rect(12, 13.8, 31, 18.2),
      rect(24, 18, 27, 22),
      rect(28.5, 18, 31, 22.5),
    );
    icon.fill(tilt(key), "yellow");
    icon.fill(tilt(ellipse(6.5, 16, 2.6)), "purple", { form: icon.form({ outline: true, shading: "flat" }) });
    return icon;
  },

  // Sprigling loot
  "seed-pouch"(palette) {
    const icon = createIcon(palette);
    icon.fill(union(stroke([[16, 9], [16, 3.5]], 1), rotate(ellipse(12, 5, 3.5, 1.8), 12, 5, 25), rotate(ellipse(20, 4, 3.5, 1.8), 20, 4, -25)), "green", { form: icon.form({ light: 1, shade: 1 }) });
    const sack = union(ellipse(16, 21.5, 11.5, 9), poly([[11, 15], [21, 15], [19.5, 11], [12.5, 11]]), ellipse(16, 10, 7.5, 2.6));
    icon.fill(sack, "rust", { form: icon.form({ outline: true }) });
    icon.fill(ellipse(16, 9.6, 5, 1.2), "rust", { form: icon.form({ shading: "flat" }), tone: "shade" });
    icon.fill(rect(10.5, 12, 21.5, 14.5), "cream", { form: icon.form({ outline: true, light: 1, shade: 1 }) });
    icon.fill(stroke([[19.5, 14.5], [21.5, 18.5]], 1), "cream", { form: icon.form({ outline: true, shading: "flat" }) });
    return icon;
  },
  "tiny-watering-can"(palette) {
    const icon = createIcon(palette);
    icon.fill(stroke([[14, 13], [12, 8], [7, 7.5], [3.5, 11], [3.5, 17.5], [6, 21]], 1.4), "green", { form: icon.form({ light: 1, shade: 1 }) });
    icon.fill(stroke([[19, 25], [26.5, 13.5]], 1.5), "green", { form: icon.form({ light: 1, shade: 1 }) });
    icon.fill(rotate(ellipse(27.5, 11.5, 2.4, 3.6), 27.5, 11.5, 35), "green", { form: icon.form({ outline: true, shading: "flat" }), tone: "light" });
    icon.fill(union(rect(6.5, 15, 20.5, 28), ellipse(13.5, 15.5, 7, 2.5)), "green", { form: icon.form({ outline: true }) });
    for (const [x, y] of [[29, 18], [26.5, 23]]) {
      icon.fill(union(ellipse(x, y + 0.7, 1.7), poly([[x, y - 2.4], [x + 1.5, y + 0.2], [x - 1.5, y + 0.2]])), "sky", { form: icon.form({ outline: true, light: 1, shade: 1 }) });
    }
    return icon;
  },
  "pressed-petal"(palette) {
    const icon = createIcon(palette);
    const card = (shape) => rotate(shape, 16, 16, -8);
    icon.fill(card(rect(5, 4, 27, 28.5)), "cream", { form: icon.form({ light: 1, shade: 2 }) });
    icon.fill(card(union(stroke([[16, 17], [15, 25.5]], 1), rotate(ellipse(19, 22.5, 3.2, 1.6), 19, 22.5, -30))), "green", { form: icon.form({ outline: true, shading: "flat" }) });
    const petals = [0, 72, 144, 216, 288].map((a) => rotate(ellipse(16, 9.2, 3, 4), 16, 13.5, a));
    icon.fill(card(union(...petals)), "pink", { form: icon.form({ outline: true, light: 1, shade: 1 }) });
    icon.fill(card(ellipse(16, 13.5, 2.3)), "yellow", { form: icon.form({ outline: true, shading: "flat" }), tone: "light" });
    icon.fill(card(rect(12, 2, 20, 5.5)), "white", { form: icon.form({ outline: true, light: 1, shade: 1 }) });
    return icon;
  },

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
