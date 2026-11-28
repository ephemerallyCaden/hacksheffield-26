export const meta = {
  id: "rubber-duck",
  name: "Puddles",
  object: "rubber duck",
  family: "oddity",
  notes: "Proud, splashy and chatty: a squat yellow duck with a big round head, a short wide orange bill, chest puffed out in a slight lean back, and orange boots for webbed feet.",
};

const LEG_TOP = 0.07;
const LEAN = -0.12;
const BODY = { r: 0.155, scale: [1, 0.75, 1.25], y: 0.18, z: 0 };
const HEAD = { r: 0.13, scale: [1.08, 1, 1], y: 0.35, z: 0.075 };
const BILL = { r: 0.066, scale: [1.35, 0.48, 0.95], drop: 0.035, ahead: 0.118, upturn: -0.12 };
const EYES = { rise: 0.03, spacing: 0.09, size: 0.036, tilt: 0.12 };

export default function build({ THREE, kit }) {
  const root = new THREE.Group();

  for (const side of [-1, 1]) {
    const boot = kit.sphere(0.056, "orange");
    boot.scale.set(1.2, 0.5, 1.45);
    boot.position.set(side * 0.072, 0.056 * 0.5, 0.0);
    boot.rotation.y = side * 0.25;
    const leg = kit.cylinder(0.026, 0.03, LEG_TOP - 0.04, "orange");
    leg.position.set(side * 0.068, 0.04 + (LEG_TOP - 0.04) / 2, 0);
    root.add(boot, leg);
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

  for (const side of [-1, 1]) {
    const wing = kit.sphere(0.07, "yellow");
    wing.scale.set(0.35, 0.6, 1.1);
    wing.rotation.x = 0.3;
    shell.add(at(wing, side * 0.14, BODY.y + 0.015, BODY.z - 0.04));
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
  face.children.forEach((eye, i) => {
    eye.rotation.y = (i === 0 ? -1 : 1) * Math.asin(eyeX / HEAD.r);
  });
  lean.add(face);

  return root;
}
