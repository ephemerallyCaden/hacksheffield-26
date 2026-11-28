export const meta = {
  id: "traffic-cone",
  name: "Coney",
  object: "traffic cone",
  family: "street furniture",
  notes: "Clumsy and cheery: a stubby, softly bulging cone on a rounded square skirt, leaning as if about to trip, in chunky cream boots, with a slightly lopsided smile on its lower band and warm painterly grain and sparkles on the orange.",
};

const LEG_TOP = 0.116;
const LEAN = -0.14;
const SKIRT = { half: 0.16, height: 0.022, bevel: 0.014, inset: 0.022 };
const BODY = { bottom: LEG_TOP + SKIRT.height + SKIRT.bevel, top: 0.472, rBottom: 0.13, rTop: 0.04, bulge: 0.013 };
/** The body, bottom to top, as [from, to] fractions of its height: orange with two proud cream bands. */
const SECTIONS = [
  [0, 0.15, "orange"],
  [0.15, 0.42, "cream"],
  [0.42, 0.59, "orange"],
  [0.59, 0.74, "cream"],
  [0.74, 1, "orange"],
];
const BAND_PROUD = 0.004;
const FACE = { t: 0.285, spacing: 0.074, size: 0.032, roll: 0.085, smileShift: 0.009 };
const BOOTS = [
  { side: -1, forward: 0.024, yaw: 0.22 },
  { side: 1, forward: -0.01, yaw: -0.15 },
];

const radiusAt = (t) => BODY.rBottom + (BODY.rTop - BODY.rBottom) * t + BODY.bulge * Math.sin(Math.PI * t);
const heightAt = (t) => BODY.bottom + (BODY.top - BODY.bottom) * t;

export default function build({ THREE, kit, style }) {
  const root = new THREE.Group();

  /** Pushes a many-sided cylinder's rim out towards a square with soft corners. */
  const squircle = (part) =>
    kit.deform(part, (v) => {
      const r = Math.hypot(v.x, v.z);
      if (r < 1e-9) return;
      const scale = 1 / ((Math.abs(v.x) / r) ** 4 + (Math.abs(v.z) / r) ** 4) ** 0.25;
      v.x *= scale;
      v.z *= scale;
    });

  for (const { side, forward, yaw } of BOOTS) {
    const boot = new THREE.Group();
    const toe = kit.sphere(0.06, "cream");
    toe.scale.set(1, 0.56, 1.32);
    toe.position.set(0, 0.06 * 0.56, 0.022);
    const shaft = kit.cylinder(0.03, 0.035, 0.085, "cream");
    shaft.position.y = 0.082;
    const cuff = kit.torus(0.034, 0.011, "cream", { segments: 8, sides: 6 });
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.088;
    boot.add(toe, shaft, cuff);
    boot.position.set(side * 0.076, 0, forward);
    boot.rotation.y = yaw;
    root.add(boot);
  }

  const lean = new THREE.Group();
  lean.position.y = LEG_TOP;
  lean.rotation.z = LEAN;
  root.add(lean);
  const at = (object, y) => {
    object.position.y = y - LEG_TOP;
    return object;
  };

  const shell = new THREE.Group();
  const orange = [];
  const plate = squircle(kit.cylinder(SKIRT.half, SKIRT.half + 0.003, SKIRT.height, "orange", { segments: 16 }));
  shell.add(at(plate, LEG_TOP + SKIRT.height / 2));
  const bevel = squircle(kit.cylinder(SKIRT.half - SKIRT.inset, SKIRT.half - 0.004, SKIRT.bevel, "orange", { segments: 16 }));
  shell.add(at(bevel, LEG_TOP + SKIRT.height + SKIRT.bevel / 2));
  const collar = kit.torus(BODY.rBottom + 0.002, 0.014, "orange", { segments: 16, sides: 6 });
  collar.rotation.x = Math.PI / 2;
  shell.add(at(collar, BODY.bottom + 0.006));
  orange.push(plate, bevel, collar);

  for (const [from, to, colour] of SECTIONS) {
    const proud = colour === "cream" ? BAND_PROUD : 0;
    const section = kit.cylinder(radiusAt(to) + proud, radiusAt(from) + proud, heightAt(to) - heightAt(from), colour);
    shell.add(at(section, (heightAt(from) + heightAt(to)) / 2));
    if (colour === "orange") orange.push(section);
  }
  const tip = kit.sphere(BODY.rTop + 0.004, "orange");
  tip.scale.set(1, 0.75, 1);
  shell.add(at(tip, BODY.top));
  orange.push(tip);
  lean.add(shell);

  const [from, to] = SECTIONS[1];
  const [low, high] = [radiusAt(from) + BAND_PROUD, radiusAt(to) + BAND_PROUD];
  const across = (FACE.t - from) / (to - from);
  const radius = low + (high - low) * across;
  const slope = Math.atan((low - high) / (heightAt(to) - heightAt(from)));
  const face = kit.face({
    y: heightAt(FACE.t) - LEG_TOP,
    z: radius * Math.cos(Math.PI / style.segments.radial) + 0.002,
    tilt: slope,
    spacing: FACE.spacing,
    size: FACE.size,
  });
  face.rotation.z = FACE.roll;
  for (const bit of face.children.slice(2)) bit.position.x += FACE.smileShift;
  lean.add(face);

  kit.jitter(root);
  kit.tone(root, { light: 0.6 });
  for (const part of orange) {
    kit.texture(part, "grain", { colour: "orange-light", density: 0.4, size: 0.005, strength: 0.3 });
    kit.texture(part, "specks", { colour: "orange-light", density: 0.012, size: 0.009, strength: 0.9 });
  }
  return root;
}
