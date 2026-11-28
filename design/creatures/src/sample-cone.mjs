// Sample creature: a traffic cone on stubby legs. It shows the module API and the kit; the real catalogue comes from
// the /creatures skill.
export const meta = {
  id: "sample-cone",
  name: "Conewell",
  object: "traffic cone",
  family: "street furniture",
  notes: "Pipeline sample: stubby legs, dot eyes and a smile on the front facet.",
};

const BODY = { bottom: 0.042, height: 0.17, radiusBottom: 0.048, radiusTop: 0.008 };

/** The cone's radius at height y (the body is a straight frustum). */
const radiusAt = (y) =>
  BODY.radiusBottom - ((y - BODY.bottom) / BODY.height) * (BODY.radiusBottom - BODY.radiusTop);

export default function build({ THREE, kit, style }) {
  const root = new THREE.Group();

  for (const side of [-1, 1]) {
    const foot = kit.box(0.022, 0.01, 0.03, "ink");
    foot.position.set(side * 0.024, 0.005, 0.004);
    const leg = kit.cylinder(0.009, 0.009, 0.022, "ink", { segments: 6 });
    leg.position.set(side * 0.024, 0.02, 0);
    root.add(foot, leg);
  }

  const skirt = kit.box(0.11, 0.012, 0.11, "orange");
  skirt.position.y = 0.036;
  root.add(kit.jitter(skirt));

  const body = kit.cylinder(BODY.radiusTop, BODY.radiusBottom, BODY.height, "orange");
  body.position.y = BODY.bottom + BODY.height / 2;
  root.add(kit.jitter(body));

  for (const [low, high] of [
    [0.062, 0.082],
    [0.14, 0.158],
  ]) {
    const stripe = kit.cylinder(radiusAt(high) + 0.0015, radiusAt(low) + 0.0015, high - low, "white");
    stripe.position.y = (low + high) / 2;
    root.add(stripe);
  }

  // kit cylinders put a flat facet at +Z; the face sits on it, leaning back with the cone's slope.
  const faceY = 0.112;
  const facetDepth = radiusAt(faceY) * Math.cos(Math.PI / style.segments.radial);
  const slope = Math.atan((BODY.radiusBottom - BODY.radiusTop) / BODY.height);
  root.add(kit.face({ y: faceY, z: facetDepth + 0.001, tilt: slope, spacing: 0.024 }));
  return root;
}
