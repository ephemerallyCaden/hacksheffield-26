import "server-only";
import { cellToLatLng } from "h3-js";

/**
 * OS National Grid reference (1 km, e.g. `SK 35 87`) of an H3 cell's centre.
 * The centre is computed here and never stored or returned (AGENTS.md P1).
 * Formulas: Ordnance Survey, "A guide to coordinate systems in Great Britain"
 * (https://www.ordnancesurvey.co.uk/documents/resources/guide-coordinate-systems-great-britain.pdf).
 */
export function osGridRefOfCell(h3: string): string {
  const [lat, lng] = cellToLatLng(h3);
  const [phi, lambda] = wgs84ToOsgb36(toRad(lat), toRad(lng));
  const [easting, northing] = nationalGrid(phi, lambda);
  return formatGridRef(easting, northing);
}

const toRad = (deg: number): number => (deg * Math.PI) / 180;

const WGS84 = { a: 6378137, b: 6356752.314245 };
const AIRY = { a: 6377563.396, b: 6356256.909 };

/** WGS84 → OSGB36 by the OS 7-parameter Helmert transform (about 5 m accuracy). */
function wgs84ToOsgb36(phi: number, lambda: number): [number, number] {
  const e2w = 1 - (WGS84.b * WGS84.b) / (WGS84.a * WGS84.a);
  const nu = WGS84.a / Math.sqrt(1 - e2w * Math.sin(phi) ** 2);
  const x1 = nu * Math.cos(phi) * Math.cos(lambda);
  const y1 = nu * Math.cos(phi) * Math.sin(lambda);
  const z1 = nu * (1 - e2w) * Math.sin(phi);

  const tx = -446.448;
  const ty = 125.157;
  const tz = -542.06;
  const s = 20.4894e-6;
  const sec = Math.PI / (180 * 3600);
  const rx = -0.1502 * sec;
  const ry = -0.247 * sec;
  const rz = -0.8421 * sec;
  const x2 = tx + (1 + s) * x1 - rz * y1 + ry * z1;
  const y2 = ty + rz * x1 + (1 + s) * y1 - rx * z1;
  const z2 = tz - ry * x1 + rx * y1 + (1 + s) * z1;

  const e2a = 1 - (AIRY.b * AIRY.b) / (AIRY.a * AIRY.a);
  const p = Math.sqrt(x2 * x2 + y2 * y2);
  let phi2 = Math.atan2(z2, p * (1 - e2a));
  for (let i = 0; i < 10; i++) {
    const nuA = AIRY.a / Math.sqrt(1 - e2a * Math.sin(phi2) ** 2);
    phi2 = Math.atan2(z2 + e2a * nuA * Math.sin(phi2), p);
  }
  return [phi2, Math.atan2(y2, x2)];
}

/** OSGB36 latitude/longitude (radians) → National Grid easting and northing (metres). */
function nationalGrid(phi: number, lambda: number): [number, number] {
  const { a, b } = AIRY;
  const F0 = 0.9996012717;
  const phi0 = toRad(49);
  const lambda0 = toRad(-2);
  const N0 = -100000;
  const E0 = 400000;
  const e2 = 1 - (b * b) / (a * a);
  const n = (a - b) / (a + b);

  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const nu = (a * F0) / Math.sqrt(1 - e2 * sinPhi * sinPhi);
  const rho = (a * F0 * (1 - e2)) / (1 - e2 * sinPhi * sinPhi) ** 1.5;
  const eta2 = nu / rho - 1;

  const dPhi = phi - phi0;
  const sPhi = phi + phi0;
  const M =
    b *
    F0 *
    ((1 + n + (5 / 4) * n ** 2 + (5 / 4) * n ** 3) * dPhi -
      (3 * n + 3 * n ** 2 + (21 / 8) * n ** 3) * Math.sin(dPhi) * Math.cos(sPhi) +
      ((15 / 8) * n ** 2 + (15 / 8) * n ** 3) * Math.sin(2 * dPhi) * Math.cos(2 * sPhi) -
      (35 / 24) * n ** 3 * Math.sin(3 * dPhi) * Math.cos(3 * sPhi));

  const tan2 = Math.tan(phi) ** 2;
  const I = M + N0;
  const II = (nu / 2) * sinPhi * cosPhi;
  const III = (nu / 24) * sinPhi * cosPhi ** 3 * (5 - tan2 + 9 * eta2);
  const IIIA = (nu / 720) * sinPhi * cosPhi ** 5 * (61 - 58 * tan2 + tan2 * tan2);
  const IV = nu * cosPhi;
  const V = (nu / 6) * cosPhi ** 3 * (nu / rho - tan2);
  const VI = (nu / 120) * cosPhi ** 5 * (5 - 18 * tan2 + tan2 * tan2 + 14 * eta2 - 58 * tan2 * eta2);

  const dL = lambda - lambda0;
  const northing = I + II * dL ** 2 + III * dL ** 4 + IIIA * dL ** 6;
  const easting = E0 + IV * dL + V * dL ** 3 + VI * dL ** 5;
  return [easting, northing];
}

/** Two 100 km square letters (the grid skips "I") then the 1 km easting and northing digits. */
function formatGridRef(easting: number, northing: number): string {
  const e100k = Math.floor(easting / 100000);
  const n100k = Math.floor(northing / 100000);
  let l1 = 19 - n100k - ((19 - n100k) % 5) + Math.floor((e100k + 10) / 5);
  let l2 = (((19 - n100k) * 5) % 25) + (e100k % 5);
  if (l1 > 7) l1++;
  if (l2 > 7) l2++;
  const letters = String.fromCharCode(65 + l1, 65 + l2);
  const km = (metres: number): string =>
    String(Math.floor((metres % 100000) / 1000)).padStart(2, "0");
  return `${letters} ${km(easting)} ${km(northing)}`;
}
