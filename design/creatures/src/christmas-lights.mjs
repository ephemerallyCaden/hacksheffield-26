export const meta = {
  id: "christmas-lights",
  name: "Twinkle",
  object: "a string of Christmas lights (street decorations)",
  family: "street furniture",
  notes: "Excitable, festive and flickery: a chunky tangle of black wire wound round and round, glowing red, yellow, green, sky and pink bulbs poking out of it every which way, two big warm bulbs at the front for eyes above a cream smile, and two stubby wire loops for legs.",
};

const BALL = { y: 0.25, radius: 0.17, squash: 0.94, roll: 0.06, lumps: 0.1 };
const WIRE = 0.012;
const BULB = { radius: 0.022, stretch: 1.35, socket: 0.013, socketLength: 0.02, lean: 0.45 };
const COLOURS = ["red", "yellow", "green", "sky", "pink"];
const EYES = { spacing: 0.116, y: 0.028, radius: 0.028, stretch: 1.2, splay: 0.2, colour: "yellow-light" };
const MOUTH = { y: -0.05, size: 0.034, colour: "cream" };
/**
 * Wire loops round the ball: each a plane (its normal), where on the ring it starts, the points that carry a bulb,
 * and the one point where it springs out of the tangle.
 */
const LOOPS = [
  { normal: [0.15, 1, 0.35], start: 0.4, bulbs: [1, 3, 5, 7], spring: 4 },
  { normal: [1, 0.25, -0.3], start: 2.2, bulbs: [1, 3, 5, 7], spring: 6 },
  { normal: [-0.7, 0.6, 0.5], start: 4.1, bulbs: [2, 4, 6, 7], spring: 3 },
  { normal: [0.55, -0.35, 0.75], start: 1.1, bulbs: [1, 2, 4, 6], spring: 5 },
];
const POINTS = 9;
const LEGS = { x: 0.07, top: 0.13, yaw: 0.35, foot: 0.019 };

/** True for a direction from the ball's centre that points into the face, where nothing may cover it. */
const inFace = (d) => d.z > 0.6 && Math.abs(d.x) < 0.62 && d.y > -0.62 && d.y < 0.55;

export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const up = new THREE.Vector3(0, 1, 0);
  const surface = (d, r) => new THREE.Vector3(d.x * r, d.y * r * BALL.squash, d.z * r);

  const ball = new THREE.Group();
  ball.position.y = BALL.y;
  ball.rotation.z = BALL.roll;
  root.add(ball);
  const wire = new THREE.Group();
  const lights = new THREE.Group();
  ball.add(wire, lights);

  const core = kit.sphere(BALL.radius, "wire");
  core.scale.y = BALL.squash;
  kit.deform(core, (vertex) => vertex.multiplyScalar(1 + (kit.random() - 0.5) * BALL.lumps));
  ball.add(kit.tone(core, { light: 0.7 }));

  /** A bulb on a socket, its base at `at`, pointing along `axis`. */
  const bulb = (at, axis, colour) => {
    const holder = new THREE.Group();
    holder.position.copy(at);
    holder.quaternion.setFromUnitVectors(up, axis.clone().normalize());
    const socket = kit.cone(BULB.socket, BULB.socketLength, "wire", { segments: 6 });
    socket.position.y = BULB.socketLength / 2;
    socket.rotation.x = Math.PI;
    const glass = kit.sphere(BULB.radius, colour, { detail: 0, glow: true });
    glass.scale.y = BULB.stretch;
    glass.position.y = BULB.socketLength + BULB.radius * BULB.stretch * 0.8;
    holder.add(socket, glass);
    return holder;
  };

  let lit = 0;
  for (const { normal, start, bulbs, spring } of LOOPS) {
    const n = new THREE.Vector3(...normal).normalize();
    const u = new THREE.Vector3().crossVectors(n, Math.abs(n.y) < 0.9 ? up : new THREE.Vector3(1, 0, 0)).normalize();
    const v = new THREE.Vector3().crossVectors(n, u);
    const directions = Array.from({ length: POINTS }, (_, i) => {
      const angle = start + (i / (POINTS - 1)) * 1.7 * Math.PI;
      return u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v, Math.sin(angle));
    });
    const points = directions.map((d, i) => {
      const tucked = i === 0 || i === POINTS - 1 || inFace(d);
      const lift = tucked ? -0.035 : i === spring ? 0.055 : i % 2 ? 0.018 : -0.002;
      return surface(d, BALL.radius + lift);
    });
    wire.add(kit.tube(new THREE.CatmullRomCurve3(points).getPoints(POINTS - 1), WIRE, "wire", { segments: 6 }));
    for (const i of bulbs) {
      if (inFace(directions[i])) continue;
      const along = points[Math.min(i + 1, POINTS - 1)].clone().sub(points[i - 1]).normalize();
      const twist = (kit.random() - 0.5) * 0.6;
      const axis = directions[i].clone().addScaledVector(along, BULB.lean * (lit % 2 ? 1 : -1) + twist);
      lights.add(bulb(points[i].clone().addScaledVector(directions[i], WIRE * 0.5), axis, COLOURS[lit++ % COLOURS.length]));
    }
  }

  const face = new THREE.Group();
  face.name = "face";
  for (const side of [-1, 1]) {
    const d = new THREE.Vector3((side * EYES.spacing) / 2 / BALL.radius, EYES.y / BALL.radius, 0);
    d.z = Math.sqrt(1 - d.x * d.x - d.y * d.y);
    const axis = new THREE.Vector3(side * EYES.splay, 0.05, 1).normalize();
    const holder = new THREE.Group();
    holder.position.copy(surface(d, BALL.radius - 0.006));
    holder.quaternion.setFromUnitVectors(up, axis);
    const socket = kit.cylinder(0.019, 0.021, 0.018, "wire", { segments: 6 });
    socket.position.y = 0.009;
    holder.add(socket);
    wire.add(holder);
    const eye = kit.sphere(EYES.radius, EYES.colour, { glow: true });
    eye.scale.y = EYES.stretch;
    eye.position.copy(holder.position).addScaledVector(axis, 0.016 + EYES.radius * EYES.stretch * 0.75);
    eye.quaternion.copy(holder.quaternion);
    face.add(eye);
  }
  const mouthZ = BALL.radius * Math.sqrt(1 - (MOUTH.y / (BALL.radius * BALL.squash)) ** 2);
  const mouth = new THREE.Group();
  mouth.position.set(0, MOUTH.y, mouthZ - 0.003);
  mouth.rotation.x = Math.asin(-MOUTH.y / BALL.radius);
  const s = MOUTH.size;
  for (const [w, x, y] of [
    [0.9 * s, 0, 0],
    [0.5 * s, -0.65 * s, 0.3 * s],
    [0.5 * s, 0.65 * s, 0.3 * s],
  ]) {
    const bit = kit.box(w, 0.35 * s, 0.4 * s, MOUTH.colour);
    bit.position.set(x, y, 0);
    mouth.add(bit);
  }
  face.add(mouth);
  ball.add(face);
  kit.tone(kit.jitter(wire));

  for (const side of [-1, 1]) {
    const path = [
      [-0.03, LEGS.top],
      [-0.038, 0.04],
      [-0.016, LEGS.foot],
      [0.016, LEGS.foot],
      [0.038, 0.04],
      [0.03, LEGS.top],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0));
    const leg = kit.tube(new THREE.CatmullRomCurve3(path).getPoints(6), WIRE * 1.2, "wire", { segments: 6 });
    leg.position.x = side * LEGS.x;
    leg.rotation.y = side * LEGS.yaw;
    root.add(kit.tone(kit.jitter(leg)));
  }

  kit.texture(core, "specks", { colour: "wire-light", size: 0.03, density: 0.03, strength: 0.7 });
  return root;
}
