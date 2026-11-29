export const meta = {
  id: "rubber-duck",
  name: "Quackle",
  object: "rubber duck",
  family: "oddity",
  notes: "Proud, splashy and chatty: a squat yellow duck with a big round head, a short wide orange bill, chest puffed out in a slight lean back, and orange boots for webbed feet.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

const LEG_TOP = 0.07;
const LEAN = -0.12;
const BODY = { r: 0.155, scale: [1, 0.75, 1.25], y: 0.18, z: 0 };
const HEAD = { r: 0.13, scale: [1.08, 1, 1], y: 0.35, z: 0.075 };
const BILL = { r: 0.066, scale: [1.35, 0.48, 0.95], drop: 0.035, ahead: 0.118, upturn: -0.12 };
const EYES = { rise: 0.03, spacing: 0.09, size: 0.036, tilt: 0.12 };

/** A rig part (design/ANIMATION.md): a group named `name` under the part `parent`, world-aligned, pivoting at `at`. */
function rigPart(THREE, name, parent, at = [0, 0, 0]) {
  const group = new THREE.Group();
  group.name = name;
  parent.updateWorldMatrix(true, false);
  group.position.copy(parent.worldToLocal(new THREE.Vector3(...at)));
  parent.add(group);
  return group;
}

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const feet = [];

  for (const side of [-1, 1]) {
    const boot = kit.sphere(0.056, "orange");
    boot.scale.set(1.2, 0.5, 1.45);
    boot.position.set(side * 0.072, 0.056 * 0.5, 0.0);
    boot.rotation.y = side * 0.25;
    const leg = kit.cylinder(0.026, 0.03, LEG_TOP - 0.04, "orange");
    leg.position.set(side * 0.068, 0.04 + (LEG_TOP - 0.04) / 2, 0);
    root.add(boot, leg);
    feet.push({ side, boot, leg });
  }

  const lean = new THREE.Group();
  lean.position.y = LEG_TOP;
  lean.rotation.x = LEAN;
  root.add(lean);
  const at = (object, x, y, z) => {
    object.position.set(x, y - LEG_TOP, z);
    return object;
  };

  const shell = new THREE.Group();
  const body = kit.sphere(BODY.r, "yellow");
  body.scale.set(...BODY.scale);
  shell.add(at(body, 0, BODY.y, BODY.z));

  const tail = kit.cylinder(0.025, 0.065, 0.12, "yellow");
  tail.rotation.x = -0.65;
  shell.add(at(tail, 0, BODY.y + 0.085, BODY.z - 0.15));

  const wings = [];
  for (const side of [-1, 1]) {
    const wing = kit.sphere(0.07, "yellow");
    wing.scale.set(0.35, 0.6, 1.1);
    wing.rotation.x = 0.3;
    shell.add(at(wing, side * 0.14, BODY.y + 0.015, BODY.z - 0.04));
    wings.push({ side, wing });
  }

  const head = kit.sphere(HEAD.r, "yellow");
  head.scale.set(...HEAD.scale);
  shell.add(at(head, 0, HEAD.y, HEAD.z));

  const bill = kit.sphere(BILL.r, "orange");
  bill.scale.set(...BILL.scale);
  bill.rotation.x = BILL.upturn;
  shell.add(at(bill, 0, HEAD.y - BILL.drop, HEAD.z + BILL.ahead));
  lean.add(kit.jitter(shell));

  const eyeX = EYES.spacing / 2 / HEAD.scale[0];
  const surface = Math.sqrt(HEAD.r ** 2 - eyeX ** 2 - EYES.rise ** 2);
  const face = kit.face({ y: HEAD.y + EYES.rise - LEG_TOP, z: HEAD.z + surface + 0.002, tilt: EYES.tilt, spacing: EYES.spacing, size: EYES.size, mouth: "none" });
  face.getObjectByName("eyes").children.forEach((eye, i) => {
    eye.rotation.y = (i === 0 ? -1 : 1) * Math.asin(eyeX / HEAD.r);
  });
  lean.add(face);

  // The rig: legs at the hips, wings at the shoulders, the tail at its root and the head at the neck, with the bill
  // and the face. The parts are world-aligned, so the rest pose is unchanged.
  root.updateMatrixWorld(true);
  const inLean = (x, y, z) => lean.localToWorld(new THREE.Vector3(x, y - LEG_TOP, z)).toArray();
  const rig = rigPart(THREE, "body", root);
  rig.add(...root.children.filter((child) => child !== rig));
  for (const { side, boot, leg } of feet) rigPart(THREE, side < 0 ? "leg-l" : "leg-r", rig, [side * 0.068, LEG_TOP, 0]).attach(boot).attach(leg);
  for (const { side, wing } of wings) rigPart(THREE, side < 0 ? "arm-l" : "arm-r", rig, inLean(side * 0.13, BODY.y + 0.045, BODY.z - 0.03)).attach(wing);
  rigPart(THREE, "extra-tail", rig, inLean(0, BODY.y + 0.037, BODY.z - 0.114)).attach(tail);
  rigPart(THREE, "head", rig, inLean(0, 0.3, 0.05)).attach(head).attach(bill).attach(face);
  return root;
}

export const motion = { amplitude: 1, tempo: 1.05 };

const HAPPY = 27;
/** A track `frames` behind the body in the one-shot happy. */
const behind = (frames, keys) => ({ offset: frames / (HAPPY - 1), keys });
/** Wing keys swinging out (sign = side) by `angles` at `times`. */
const flap = (sign, times, angles) => times.map((at, i) => ({ at, rotation: [0, 0, sign * angles[i]] }));
const WING_TIMES = [0, 0.09, 0.24, 0.36, 0.5, 0.57, 0.68, 0.8, 0.9, 1];
const WING_ANGLES = [0, -0.1, 0.65, -0.08, 0.08, 0.5, 0, 0.22, 0.18, 0];

/** Quackle' happy: two splashy hops with its wings flung out, then a proud chest puff with its chin up. */
export const clips = {
  happy: {
    fps: 30,
    frames: HAPPY,
    loop: false,
    jumps: [
      [0.09, 0.36],
      [0.44, 0.68],
    ],
    tracks: {
      body: {
        arc: false,
        keys: [
          { at: 0, squash: 1, position: [0, 0, 0], scale: [1, 1, 1] },
          { at: 0.09, squash: 0.8, position: [0, 0, 0], ease: "out" },
          { at: 0.18, squash: 1.18 },
          { at: 0.24, position: [0, 0.07, 0], ease: "in" },
          { at: 0.36, squash: 0.86, position: [0, 0, 0] },
          { at: 0.44, squash: 0.84, position: [0, 0, 0], ease: "out" },
          { at: 0.52, squash: 1.12 },
          { at: 0.57, position: [0, 0.05, 0], ease: "in" },
          { at: 0.68, squash: 0.9, position: [0, 0, 0], scale: [1, 1, 1] },
          { at: 0.78, squash: 1, scale: [1.03, 0.98, 1.06] },
          { at: 0.9, scale: [1.03, 0.98, 1.06] },
          { at: 1, squash: 1, position: [0, 0, 0], scale: [1, 1, 1] },
        ],
      },
      head: behind(2, [
        { at: 0, rotation: [0, 0, 0] },
        { at: 0.24, rotation: [-0.12, 0, 0] },
        { at: 0.36, rotation: [0.1, 0, 0] },
        { at: 0.57, rotation: [-0.1, 0, 0] },
        { at: 0.68, rotation: [0.08, 0, 0] },
        { at: 0.8, rotation: [-0.2, 0, 0.04] },
        { at: 0.9, rotation: [-0.2, 0, 0.04] },
        { at: 1, rotation: [0, 0, 0] },
      ]),
      "arm-l": behind(3, flap(-1, WING_TIMES, WING_ANGLES)),
      "arm-r": behind(3, flap(1, WING_TIMES, WING_ANGLES)),
      "extra-tail": behind(3, flap(1, [0, 0.24, 0.36, 0.57, 0.68, 0.8, 0.9, 1], [0, 0.3, -0.2, 0.25, -0.2, 0.15, -0.08, 0])),
      eyes: [
        { at: 0.76, scale: [1, 1, 1], ease: "linear" },
        { at: 0.8, scale: [1, 0.35, 1] },
        { at: 0.9, scale: [1, 0.35, 1], ease: "linear" },
        { at: 0.94, scale: [1, 1, 1] },
      ],
    },
  },
};
