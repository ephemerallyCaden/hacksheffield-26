export const meta = {
  id: "christmas-lights",
  name: "Twinkle",
  object: "a string of Christmas lights (street decorations)",
  family: "street furniture",
  notes: "Excitable, festive and flickery: no ball at all, just an airy, rounded tangle of looping dark-indigo wire you can see through, knotted all the way through the middle, studded with glowing red, yellow, green, sky and pink bulbs on little sockets (a few glowing from deep inside), two big warm bulbs at the front for eyes above a cream smile bent into the wire, and two wire loops dropping down for stubby legs.",
};

/** Its 2D sheet is for the screen mockups and prototype only (#241): the app plays the GLB in AR and shows the card. */
export const sprites = { clips: ["idle", "popout"] };

/** The tangle: a rounded cloud of wire loops round this centre, `radius` across and squashed a little in height. */
const TANGLE = { y: 0.28, radius: 0.165, squash: 0.94 };
/**
 * The wire: `radius` thick, `sides` facets round. Strands are laid out `step` apart, pushed apart over `passes` until
 * no two pass closer than `gap` between their surfaces, then traced with segments that turn at most `bend` radians
 * and run at most `length` m.
 */
const WIRE = { radius: 0.0095, sides: 5, gap: 0.0065, step: 0.008, bend: 0.5, length: 0.065, passes: 90 };
/**
 * The face tunnel, relative to the tangle's centre: no other wire's middle passes through this box, from `behind` the
 * centre forwards, so nothing crosses in front of the face.
 */
const TUNNEL = { halfWidth: 0.105, bottom: -0.088, top: 0.074, behind: -0.02 };
/**
 * The face bands: the eyes' wire and the smile's wire cross the front at height `front` (as a direction from the
 * centre) and `sink` × the tangle's radius out, run level for `flat` radians either side, then climb or drop to `back`.
 */
const EYES = { front: 0.19, back: 0.78, sink: 0.92, flat: 0.6, x: 0.06, splay: 0.2, lift: 0.07, colour: "yellow-light" };
const SMILE = { front: -0.3, back: -0.76, sink: 1.05, flat: 0.5, half: 0.04, depth: 0.03, colour: "cream" };
/** Rings round the tangle: the direction they circle, how far out (radians), a wobble and a swell ([amount, waves, phase]). */
const RINGS = [
  { towards: [-1, 0.12, -0.12], spread: 0.74, wobble: [0.1, 2, 1.7], swell: [0.06, 3, 0.4] },
  { towards: [1, -0.1, -0.15], spread: 0.74, wobble: [0.1, 3, 2.9], swell: [0.07, 2, 2.2] },
  { towards: [0.12, 0.15, 1], spread: Math.PI / 2, wobble: [0.12, 2, 4.1], swell: [0.06, 3, 3] },
];
/**
 * Loops through the inside of the tangle, in tangle radii from its centre: `centre + a cos t + b sin t` (or
 * `b sin 2t` for a figure of eight that crosses itself), swelling in their plane and wobbled out of it
 * ([amount, waves, phase]). Each runs from the outer wire at the back in through the middle, behind the face, so the
 * knot goes all the way through.
 */
const INNER = [
  { centre: [-0.1, 0.1, -0.45], a: [-0.6, 0.48, 0.1], b: [0.25, 0.38, -0.3], swell: [0.1, 3, 0.8], wobble: [0.12, 3, 0.4] },
  { centre: [0.05, 0, -0.5], a: [0.5, 0.5, 0.05], b: [-0.25, 0.2, -0.3], swell: [0.1, 3, 2.4], wobble: [0.12, 2, 1.9] },
  { centre: [0.3, 0.1, -0.55], a: [0, 0.55, 0], b: [0.1, 0, 0.3], swell: [0.06, 2, 0], wobble: [0.1, 1, 0], eight: true },
];
/** A curl that loops out of the tangle: where it sits, how big, and which way its loop faces. */
const CURLS = [{ at: [0.35, 0.85, -0.4], radius: 0.05, facing: [1, 0.2, 0.6] }];
/**
 * The legs: two wire loops, `x` out and yawed, hanging from inside the tangle to the ground ([across, up], metres).
 * They hold their shape; the tangle's strands give way round them.
 */
const LEGS = {
  x: 0.07,
  yaw: 0.3,
  radius: 0.0105,
  shape: [[0, 0], [0.026, 0.005], [0.039, 0.03], [0.037, 0.085], [0.031, 0.134], [0.012, 0.16], [-0.012, 0.16], [-0.031, 0.134], [-0.037, 0.085], [-0.039, 0.03], [-0.026, 0.005]],
};
/** A bulb: a socket clamped round the wire and a glass on top, as lathe profiles ([radius, height up its axis]). */
const BULB = {
  count: 11,
  sides: 5,
  socket: [[0, -0.004], [0.011, 0], [0.0085, 0.016]],
  glass: [[0.0085, 0.016], [0.015, 0.03], [0.011, 0.05], [0, 0.057]],
  reach: [0.006, 0.054],
  girth: 0.0155,
  lean: 0.35,
};
const EYE_BULB = {
  sides: 8,
  socket: [[0, -0.005], [0.0145, 0], [0.0125, 0.012]],
  glass: [[0.0125, 0.012], [0.022, 0.02], [0.025, 0.034], [0.017, 0.049], [0, 0.054]],
  girth: 0.026,
};
/**
 * Bulbs nested inside, one on each inner loop: on wire between `rho` tangle radii from the centre, with the tip no
 * further out than `tip`, at least `deep` m behind the centre and `clear` m from the eyes and the smile seen from the
 * front, so none reads as part of the face. Each is tried pointing `turns` ways round its wire, and keeps `margin` m
 * clear of every wire but its own within `own` points of its socket.
 */
const NEST = { rho: [0.3, 0.85], tip: 0.95, deep: 0.03, clear: 0.075, turns: 8, own: 4, margin: 0.005 };
const COLOURS = ["red", "yellow", "green", "sky", "pink"];

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const smooth = (x) => x * x * (3 - 2 * x);
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** The closest points of segments p1q1 and p2q2, as [s, t] along each. */
function closest(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1);
  const d2 = q2.clone().sub(p2);
  const r = p1.clone().sub(p2);
  const [a, e, f, c, b] = [d1.dot(d1), d2.dot(d2), d2.dot(r), d1.dot(r), d1.dot(d2)];
  const denom = a * e - b * b;
  let s = denom > 1e-14 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
  let t = (b * s + f) / e;
  if (t < 0) [t, s] = [0, clamp(-c / a, 0, 1)];
  else if (t > 1) [t, s] = [1, clamp((b - c) / a, 0, 1)];
  return [s, t];
}

const segmentGap = (p1, q1, p2, q2) => {
  const [s, t] = closest(p1, q1, p2, q2);
  return p1.clone().lerp(q1, s).distanceTo(p2.clone().lerp(q2, t));
};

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
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const up = V(0, 1, 0);
  const centre = V(0, TANGLE.y, 0);
  const R = TANGLE.radius;
  const shell = (d, rho) => V(d.x * R * rho, d.y * R * rho * TANGLE.squash, d.z * R * rho).add(centre);
  const samples = (length) => Math.ceil(length / WIRE.step);
  const loop = (count, at) => Array.from({ length: count }, (_, i) => at((2 * Math.PI * i) / count));
  /** Two unit vectors across `towards`. */
  const across = (towards) => {
    const u = V().crossVectors(towards, Math.abs(towards.y) < 0.9 ? up : V(1, 0, 0)).normalize();
    return [u, V().crossVectors(towards, u)];
  };

  /** Strands: closed loops of points `step` apart, some pinned in place, some kept as vertices when traced. */
  const strands = [];
  const strand = (points, { radius = WIRE.radius, pinned = () => false, face = false, inner = false } = {}) => {
    const s = { points, base: points.map((p) => p.clone()), radius, pinned: points.map(pinned), keep: new Set(), face, inner };
    strands.push(s);
    return s;
  };

  // The face bands cross the front at the eyes' and the smile's height, then run round the sides to the back, the
  // eye band climbing over the top and the smile band dropping under, so neither passes behind the face.
  const band = ({ front, back, sink, flat }, dip) =>
    loop(samples(2.2 * Math.PI * R), (angle) => {
      const phi = wrap(angle);
      const away = smooth(clamp((Math.abs(phi) - flat) / 1.4, 0, 1));
      const y = front + (back - front) * away;
      const d = V(Math.sin(phi) * Math.sqrt(1 - y * y), y, Math.cos(phi) * Math.sqrt(1 - y * y));
      const p = shell(d, sink + (1 - sink) * away + away * 0.05 * Math.sin(3 * phi + front * 7));
      if (dip && p.z > 0 && Math.abs(p.x) < SMILE.half * 1.6) {
        p.y -= SMILE.depth * Math.cos((Math.PI * p.x) / (SMILE.half * 3.2)) ** 2;
      }
      return p;
    });
  const frontPin = (p) => p.z > centre.z && Math.abs(p.x) < 0.14;
  const eyeStrand = strand(band(EYES, false), { pinned: frontPin, face: true });
  const smileStrand = strand(band(SMILE, true), { pinned: frontPin, face: true });

  for (const { towards, spread, wobble, swell } of RINGS) {
    const c = V(...towards).normalize();
    const [u, v] = across(c);
    strand(
      loop(samples(2 * Math.PI * R * Math.sin(spread)), (angle) => {
        const alpha = spread + wobble[0] * Math.sin(wobble[1] * angle + wobble[2]);
        const d = c.clone().multiplyScalar(Math.cos(alpha));
        d.addScaledVector(u, Math.sin(alpha) * Math.cos(angle)).addScaledVector(v, Math.sin(alpha) * Math.sin(angle));
        return shell(d, 1 + swell[0] * Math.sin(swell[1] * angle + swell[2]));
      }),
    );
  }
  for (const { centre: c, a, b, swell, wobble, eight } of INNER) {
    const [middle, A, B] = [c, a, b].map((v) => V(...v));
    const normal = V().crossVectors(A, B).normalize();
    const curve = new THREE.CatmullRomCurve3(
      loop(96, (t) =>
        shell(
          A.clone()
            .multiplyScalar(Math.cos(t))
            .addScaledVector(B, eight ? Math.sin(2 * t) : Math.sin(t))
            .multiplyScalar(1 + swell[0] * Math.sin(swell[1] * t + swell[2]))
            .add(middle)
            .addScaledVector(normal, wobble[0] * Math.sin(wobble[1] * t + wobble[2])),
          1,
        ),
      ),
      true,
      "centripetal",
    );
    strand(curve.getSpacedPoints(samples(curve.getLength())).slice(0, -1), { inner: true });
  }
  for (const { at, radius, facing } of CURLS) {
    const out = V(...at).normalize();
    const n = V(...facing).addScaledVector(out, -V(...facing).dot(out)).normalize();
    const side = V().crossVectors(n, out);
    const middle = shell(out, 0.97);
    strand(
      loop(samples(2 * Math.PI * radius), (angle) =>
        middle.clone().addScaledVector(out, radius * Math.cos(angle)).addScaledVector(side, radius * Math.sin(angle)),
      ),
    );
  }
  const legs = [];
  for (const sideSign of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3(LEGS.shape.map(([x, y]) => V(x, y, 0)), true, "centripetal");
    const turn = new THREE.Quaternion().setFromAxisAngle(up, sideSign * LEGS.yaw);
    const points = curve.getSpacedPoints(samples(curve.getLength())).slice(0, -1);
    legs.push({
      side: sideSign,
      s: strand(
        points.map((p) => p.applyQuaternion(turn).add(V(sideSign * LEGS.x, LEGS.radius, 0))),
        { radius: LEGS.radius, pinned: () => true },
      ),
    });
  }

  // Push the strands apart where they cross, so each passes over or under the other instead of through it, and
  // out of the face tunnel. The pushes are smoothed along each strand so the wire bends round, not kinks.
  const at = (s, i) => s.points[(i + s.points.length) % s.points.length];
  const tunnelPush = (p) => {
    const x = p.x - centre.x;
    const y = p.y - centre.y;
    if (p.z - centre.z < TUNNEL.behind) return null;
    const out = [TUNNEL.halfWidth - Math.abs(x), TUNNEL.top - y, y - TUNNEL.bottom];
    if (Math.min(...out) <= 0) return null;
    const [side, top, bottom] = out;
    if (side <= top && side <= bottom) return V(Math.sign(x || 1) * side, 0, 0);
    return top <= bottom ? V(0, top, 0) : V(0, -bottom, 0);
  };
  for (let pass = 0; pass < WIRE.passes; pass++) {
    const pushes = strands.map((s) => s.points.map(() => V()));
    for (let a = 0; a < strands.length; a++) {
      for (let b = a; b < strands.length; b++) {
        const [A, B] = [strands[a], strands[b]];
        const need = A.radius + B.radius + WIRE.gap;
        for (let i = 0; i < A.points.length; i++) {
          const [p1, q1] = [at(A, i), at(A, i + 1)];
          for (let j = a === b ? i + 1 : 0; j < B.points.length; j++) {
            if (a === b && Math.min(j - i, A.points.length - (j - i)) * WIRE.step < need * 2.5) continue;
            const [p2, q2] = [at(B, j), at(B, j + 1)];
            if (p1.distanceToSquared(p2) > (need + 2 * WIRE.step) ** 2) continue;
            const [s, t] = closest(p1, q1, p2, q2);
            const pa = p1.clone().lerp(q1, s);
            const pb = p2.clone().lerp(q2, t);
            const gap = pa.distanceTo(pb);
            if (gap >= need) continue;
            const away = gap > 1e-6 ? pa.sub(pb).divideScalar(gap) : V().crossVectors(q1.clone().sub(p1), q2.clone().sub(p2)).normalize();
            const freeA = !(A.pinned[i] && A.pinned[(i + 1) % A.points.length]);
            const freeB = !(B.pinned[j] && B.pinned[(j + 1) % B.points.length]);
            if (!freeA && !freeB) continue;
            const amount = (need - gap) * (freeA && freeB ? 0.5 : 1);
            if (freeA) {
              pushes[a][i].addScaledVector(away, amount * (1 - s));
              pushes[a][(i + 1) % A.points.length].addScaledVector(away, amount * s);
            }
            if (freeB) {
              pushes[b][j].addScaledVector(away, -amount * (1 - t));
              pushes[b][(j + 1) % B.points.length].addScaledVector(away, -amount * t);
            }
          }
        }
      }
    }
    const settling = pass < WIRE.passes * 0.75;
    strands.forEach((s, k) => {
      s.points.forEach((p, i) => {
        if (s.pinned[i]) return;
        p.addScaledVector(pushes[k][i], 0.7);
        const out = s.face ? null : tunnelPush(p);
        if (out) p.addScaledVector(out, 0.5);
      });
      if (!settling) return;
      const n = s.points.length;
      for (let round = 0; round < 2; round++) {
        const moved = s.points.map((p, i) => p.clone().sub(s.base[i]));
        s.points.forEach((p, i) => {
          if (s.pinned[i]) return;
          const mean = moved[(i + n - 1) % n].clone().add(moved[(i + 1) % n]).multiplyScalar(0.5);
          p.copy(s.base[i]).add(moved[i].lerp(mean, 0.35));
        });
      }
    });
  }

  // The eyes and the smile's ends sit at fixed points on their bands, so those stay vertices of the traced wire.
  const nearestFront = (s, x) =>
    s.points.reduce((best, p, i) => (p.z > 0 && Math.abs(p.x - x) < Math.abs(s.points[best].x - x) ? i : best), 0);
  const eyeAt = [-1, 1].map((side) => nearestFront(eyeStrand, side * EYES.x));
  eyeAt.forEach((i) => eyeStrand.keep.add(i));
  const smileIn = (p) => p.z > 0 && Math.abs(p.x) <= SMILE.half;
  smileStrand.points.forEach((p, i, all) => {
    if (smileIn(p) !== smileIn(all[(i + 1) % all.length])) smileStrand.keep.add(smileIn(p) ? i : (i + 1) % all.length);
  });
  for (const x of [-0.5, 0, 0.5]) smileStrand.keep.add(nearestFront(smileStrand, x * SMILE.half));

  /** The direction of a strand at point i, measured across a few points so small wiggles don't count. */
  const heading = (s, i) => at(s, i + 3).clone().sub(at(s, i - 3)).normalize();
  /** The strand traced with as few vertices as keep it smooth: indices into its points. */
  const trace = (s) => {
    const n = s.points.length;
    const start = s.keep.size ? Math.min(...s.keep) : 0;
    const out = [start];
    let i = start;
    while (true) {
      let j = i + 1;
      while (j + 1 - start <= n && !s.keep.has(j % n)) {
        const next = j + 1;
        if (at(s, next).distanceTo(at(s, i)) > WIRE.length || heading(s, i).angleTo(heading(s, next)) > WIRE.bend) break;
        j = next;
      }
      if (j - start >= n) break;
      out.push(j % n);
      i = j;
    }
    return out.map((k) => s.points[k]);
  };

  /** Tube rings round a closed path, carried along without twisting and evened out so the loop closes cleanly. */
  const rings = (path, radius) => {
    const n = path.length;
    const tangents = path.map((_, i) => path[(i + 1) % n].clone().sub(path[(i + n - 1) % n]).normalize());
    const normals = [];
    const normal = Math.abs(tangents[0].z) < 0.9 ? V(0, 0, 1) : V(0, 1, 0);
    normal.addScaledVector(tangents[0], -normal.dot(tangents[0])).normalize();
    const turn = new THREE.Quaternion();
    for (let i = 0; i <= n; i++) {
      const [from, to] = [tangents[(i + n - 1) % n], tangents[i % n]];
      if (i > 0) normal.applyQuaternion(turn.setFromUnitVectors(from, to));
      normal.addScaledVector(to, -normal.dot(to)).normalize();
      normals.push(normal.clone());
    }
    const twist = Math.atan2(V().crossVectors(normals[n], normals[0]).dot(tangents[0]), normals[n].dot(normals[0]));
    return path.map((middle, i) => {
      const t = tangents[i];
      const f = normals[i].clone().applyAxisAngle(t, (twist * i) / n);
      const side = V().crossVectors(f, t);
      return Array.from({ length: WIRE.sides }, (_, j) => {
        const angle = Math.PI / 2 + Math.PI / WIRE.sides + (2 * Math.PI * j) / WIRE.sides;
        return middle.clone().addScaledVector(side, radius * Math.cos(angle)).addScaledVector(f, radius * Math.sin(angle));
      });
    });
  };
  /** The segments from ring i to ring i + 1 for each i where `take(i)`, as one geometry. */
  const tubeGeometry = (ringList, take) => {
    const positions = [];
    const corner = (c) => positions.push(c.x, c.y, c.z);
    ringList.forEach((here, i) => {
      if (!take(i)) return;
      const next = ringList[(i + 1) % ringList.length];
      for (let j = 0; j < WIRE.sides; j++) {
        const k = (j + 1) % WIRE.sides;
        [here[j], here[k], next[k], here[j], next[k], next[j]].forEach(corner);
      }
    });
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  };

  // A few bulbs nested deep in the tangle, one on each inner loop, as far from the face and each other as fits, so they
  // glow out through the gaps from every side. They're fitted to the relaxed wire, and each socket's point stays a
  // vertex of the traced wire.
  const capsule = (where, axis, reach) => [where.clone().addScaledVector(axis, reach[0]), where.clone().addScaledVector(axis, reach[1])];
  const features = [...eyeAt.map((i) => eyeStrand.points[i]), smileStrand.points[nearestFront(smileStrand, 0)]];
  const offFace = (p) => features.every((e) => Math.hypot(p.x - e.x, p.y - e.y) >= NEST.clear);
  const fine = strands.flatMap((s) => s.points.map((p, i) => ({ s, i, p, q: at(s, i + 1) })));
  const nested = [];
  for (const s of strands.filter((t) => t.inner)) {
    let best = null;
    let bestScore = -Infinity;
    s.points.forEach((p, i) => {
      const rho = p.distanceTo(centre) / R;
      if (rho < NEST.rho[0] || rho > NEST.rho[1] || p.z - centre.z > -NEST.deep || !offFace(p)) return;
      const own = (w) => w.s === s && Math.min(Math.abs(w.i - i), s.points.length - Math.abs(w.i - i)) <= NEST.own;
      const near = fine.filter((w) => w.p.distanceTo(p) < BULB.reach[1] + 0.04 && !own(w));
      const [u, v] = across(heading(s, i));
      for (const axis of loop(NEST.turns, (angle) => u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v, Math.sin(angle)))) {
        const ends = capsule(p, axis, BULB.reach);
        if (ends[1].distanceTo(centre) > R * NEST.tip || !offFace(ends[1])) continue;
        const score = Math.min(...[...features, ...nested.map((o) => o.ends[1])].map((o) => ends[1].distanceTo(o)));
        if (score <= bestScore) continue;
        if (near.some((w) => segmentGap(...ends, w.p, w.q) < BULB.girth + w.s.radius + NEST.margin)) continue;
        if (nested.some((o) => segmentGap(...ends, ...o.ends) < 2 * BULB.girth + 0.006)) continue;
        [best, bestScore] = [{ s, i, p, axis, ends }, score];
      }
    });
    if (!best) continue;
    s.keep.add(best.i);
    nested.push(best);
  }

  const body = new THREE.Group();
  body.name = "body";
  const face = new THREE.Group();
  face.name = "face";
  body.add(face);
  const traced = strands.map((s) => {
    const path = trace(s);
    const tubeRings = rings(path, s.radius);
    const cream = (k) => s === smileStrand && smileIn(path[k]) && smileIn(path[(k + 1) % path.length]);
    const wire = kit.mesh(tubeGeometry(tubeRings, (k) => !cream(k)), "wire");
    body.add(wire);
    if (s === smileStrand) face.add(kit.mesh(tubeGeometry(tubeRings, cream), SMILE.colour));
    return { s, path, wire };
  });
  const wireSegments = traced.flatMap(({ s, path }) => path.map((p, k) => ({ p, q: path[(k + 1) % path.length], radius: s.radius })));

  /** A socket clamped round the wire at `where` and its glass, pointing along `axis`; the glass goes in `glassParent`. */
  const lathe = (profile, sides, colour, options) =>
    kit.mesh(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), sides), colour, options);
  const bulb = (where, axis, colour, kind, glassParent) => {
    const turn = new THREE.Quaternion().setFromUnitVectors(up, axis);
    const socket = lathe(kind.socket, kind.sides, "wire");
    const glass = lathe(kind.glass, kind.sides, colour, { glow: true });
    for (const [part, parent] of [[socket, body], [glass, glassParent]]) {
      part.position.copy(where);
      part.quaternion.copy(turn);
      parent.add(part);
    }
    return glass;
  };
  /** The glass of every bulb on the body (the eyes' are in the face), each with the top of its socket. */
  const lights = [];

  const placed = [];
  const eyeGlass = [];
  eyeAt.forEach((i, n) => {
    const where = eyeStrand.points[i];
    const axis = V((n ? 1 : -1) * EYES.splay, EYES.lift, 1).normalize();
    eyeGlass.push(bulb(where, axis, EYES.colour, EYE_BULB, face));
    const tip = EYE_BULB.glass[EYE_BULB.glass.length - 1][1];
    placed.push({ ends: capsule(where, axis, [0, tip]), girth: EYE_BULB.girth, colour: EYES.colour });
  });

  // Bulbs on the outside of the tangle, spread as evenly as they fit without touching wire, the face or each other.
  const inFront = (p) => p.z - centre.z > 0 && Math.abs(p.x - centre.x) < TUNNEL.halfWidth + 0.02 && p.y - centre.y < TUNNEL.top + 0.02;
  const candidates = traced.flatMap(({ s, path }) => {
    if (s.radius === LEGS.radius) return [];
    return path.flatMap((p, k) => {
      const d = p.clone().sub(centre);
      if (d.length() < R * 0.88 || inFront(p) || d.normalize().y < -0.72) return [];
      const t = path[(k + 1) % path.length].clone().sub(path[(k + path.length - 1) % path.length]).normalize();
      return [{ p, t, axis: d.addScaledVector(t, -d.dot(t)).normalize() }];
    });
  });
  const clear = (p, axis) => {
    const [a, b] = capsule(p, axis, BULB.reach);
    for (const w of wireSegments) {
      if (w.p === p || w.q === p) continue;
      if (segmentGap(a, b, w.p, w.q) < BULB.girth + w.radius + 0.002) return false;
    }
    return placed.every((other) => segmentGap(a, b, ...other.ends) > BULB.girth + other.girth + 0.006);
  };
  const colourFor = (p) => {
    const near = placed.filter((o) => o.ends[1].distanceTo(p) < 0.12).map((o) => o.colour);
    return COLOURS.map((_, i) => COLOURS[(placed.length + i) % COLOURS.length]).find((c) => !near.includes(c)) ?? COLOURS[0];
  };

  for (const { p, axis, ends } of nested) {
    const colour = colourFor(p);
    lights.push({ glass: bulb(p, axis, colour, BULB, body), seat: BULB.socket.at(-1)[1] });
    placed.push({ ends, girth: BULB.girth, colour });
  }

  let flip = 1;
  const outerStart = placed.length;
  while (placed.length < outerStart + BULB.count) {
    let best = null;
    let bestScore = -Infinity;
    for (const c of candidates) {
      const tip = c.p.clone().addScaledVector(c.axis, BULB.reach[1]);
      const score = Math.min(...placed.map((o) => tip.distanceTo(o.ends[1]))) + (c.p.y - centre.y) * 0.05;
      if (score > bestScore && clear(c.p, c.axis)) [best, bestScore] = [c, score];
    }
    if (!best) break;
    flip = -flip;
    const binormal = V().crossVectors(best.t, best.axis);
    const twist = (kit.random() - 0.5) * 0.5;
    const leant = (lean) => best.axis.clone().addScaledVector(best.t, lean).addScaledVector(binormal, twist).normalize();
    const axis = [leant(flip * BULB.lean), leant(-flip * BULB.lean), leant(0)].find((a) => clear(best.p, a)) ?? best.axis;
    const colour = colourFor(best.p);
    lights.push({ glass: bulb(best.p, axis, colour, BULB, body), seat: BULB.socket.at(-1)[1] });
    placed.push({ ends: capsule(best.p, axis, BULB.reach), girth: BULB.girth, colour });
    candidates.splice(candidates.indexOf(best), 1);
  }

  kit.tone(body);
  kit.texture(body, "patches", { colour: "wire-light", size: 0.03, density: 0.18, strength: 0.45 });

  const root = new THREE.Group();
  root.add(body);
  body.position.y = -new THREE.Box3().setFromObject(body, true).min.y;

  // The rig: the face and its eyes pivot between the eye bulbs, and each bulb's glass on top of its socket, which stays clamped on the
  // wire. The wire-loop legs pivot on the ground at the base centre, where their feet stand: a textured part's patches
  // are projected in the part's own space, so a pivot anywhere else would move the tangle's patches. The parts are
  // world-aligned, so the rest pose is unchanged.
  root.updateMatrixWorld(true);
  const eyes = eyeAt.map((i) => eyeStrand.points[i]);
  const between = eyes[0].clone().add(eyes[1]).multiplyScalar(0.5);
  face.position.copy(between);
  for (const child of face.children) child.position.sub(between);
  // The eye bulbs' glass, in the face's own "eyes" part, so a blink shuts them and leaves the smile. It is made only
  // now: a new Group draws on the seeded Math.random, and the bulbs above must keep their places.
  const eyeBulbs = new THREE.Group();
  eyeBulbs.name = "eyes";
  face.add(eyeBulbs);
  eyeBulbs.add(...eyeGlass);
  for (const { side, s } of legs) {
    const { wire } = traced.find((t) => t.s === s);
    rigPart(THREE, side < 0 ? "leg-l" : "leg-r", body, body.getWorldPosition(V()).toArray()).attach(wire);
  }
  lights.forEach(({ glass, seat }, i) => {
    const top = glass.position.clone().add(V(0, seat, 0).applyQuaternion(glass.quaternion));
    rigPart(THREE, `extra-bulb-${i + 1}`, body, body.localToWorld(top).toArray()).attach(glass);
  });
  return root;
}

export const motion = { amplitude: 1.1, tempo: 1.2 };

const IDLE = 66;
/** The bulbs on the body: one nested on each inner loop, then the outer ones. */
const LIGHTS = INNER.length + BULB.count;
/**
 * A bulb's flicker in the idle: a quick pop of its glass, a dip and a recovery, at its own moment in the loop (spread
 * by the golden ratio), over a slow lagging drift on its socket.
 */
const flicker = (i) => ({
  offset: (i * 0.618) % 1,
  keys: [
    { at: 0, scale: 1, rotation: [0, 0, 0] },
    { at: 0.05, scale: 1.22, ease: "out" },
    { at: 0.09, scale: 0.86 },
    { at: 0.13, scale: 1.1 },
    { at: 0.18, scale: 1 },
    { at: 0.5, rotation: [0.05, 0, 0.06] },
    { at: 1, scale: 1, rotation: [0, 0, 0] },
  ],
});

/** Twinkle's idle: quick, excited breaths, a blink, and every bulb flickering in turn. */
export const clips = {
  idle: {
    fps: 30,
    frames: IDLE,
    loop: true,
    tracks: {
      body: [
        { at: 0, squash: 1 },
        { at: 0.25, squash: 1.045 },
        { at: 0.5, squash: 0.985 },
        { at: 0.75, squash: 1.04 },
        { at: 1, squash: 1 },
      ],
      eyes: [40, 41, 42, 43].map((f, i) => ({ at: f / IDLE, scale: [1, i === 1 || i === 2 ? 0.1 : 1, 1], ease: "linear" })),
      ...Object.fromEntries(Array.from({ length: LIGHTS }, (_, i) => [`extra-bulb-${i + 1}`, flicker(i)])),
    },
  },
};
