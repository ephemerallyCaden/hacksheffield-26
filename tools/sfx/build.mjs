// The find's sound effects (#288): short synthesized blips, thumps and plinks, written as mono 16-bit WAVs to
// mobile/assets/sfx/. Our own sounds, so there's nothing to license. Deterministic: the noise comes from a seeded
// generator, so a rebuild writes the same bytes. Run `npm run sfx:build`.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { seededRandom } from "../creatures/seed.mjs";

const RATE = 44_100;
const OUT = path.join(import.meta.dirname, "..", "..", "mobile", "assets", "sfx");
const TAU = 2 * Math.PI;

/** Seeded white noise, uniform in [-1, 1). */
function noise(seed) {
  const random = seededRandom(seed);
  return () => 2 * random() - 1;
}

/** A one-pole low-pass at `hz`, fed one sample at a time. */
function lowpass(hz) {
  const k = 1 - Math.exp((-TAU * hz) / RATE);
  let y = 0;
  return (x) => (y += k * (x - y));
}

/** A linear attack over `attack` s, then an exponential decay with time constant `tau` s. */
const strike = (t, attack, tau) => (t < attack ? t / attack : Math.exp(-(t - attack) / tau));

/** A sine whose frequency follows `hz(t)`, integrated sample by sample so a sweep stays smooth. */
function oscillator(hz) {
  let phase = 0;
  return (t) => {
    phase += (TAU * hz(t)) / RATE;
    return phase;
  };
}

/** Renders `seconds` of `sample(t)`, scales the peak to `peak` and fades the last 4 ms out, so no sound ends on a click. */
function render(seconds, peak, sample) {
  const n = Math.round(seconds * RATE);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = sample(i / RATE);
  const max = out.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  const fade = Math.round(0.004 * RATE);
  for (let i = 0; i < n; i++) out[i] *= (peak / max) * Math.min(1, (n - 1 - i) / fade);
  return out;
}

/** A RIFF/WAVE file: PCM, mono, 16-bit, little-endian. */
function wav(samples) {
  const data = samples.length * 2;
  const buffer = Buffer.alloc(44 + data);
  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + data, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(RATE, 24);
  buffer.writeUInt32LE(RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(data, 40);
  samples.forEach((x, i) => buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32_767), 44 + i * 2));
  return buffer;
}

/** A "!" wakes: a light sine blip. */
function tick() {
  return render(0.035, 0.45, (t) => Math.sin(TAU * 1_900 * t) * strike(t, 0.0008, 0.007));
}

/** Interact: a soft wooden tok, one hit with no mechanical rattle, so it never reads as a shutter (P2). */
function click() {
  const rand = noise(2);
  const air = lowpass(2_000);
  return render(0.045, 0.4, (t) => {
    const body = Math.sin(TAU * 650 * t) * strike(t, 0.0005, 0.009);
    const knock = 0.4 * Math.sin(TAU * 1_300 * t) * strike(t, 0.0005, 0.004);
    return body + knock + 0.3 * air(rand()) * strike(t, 0.0003, 0.0015);
  });
}

/** The print resolves: low filtered noise over a sine that drops from 95 to 48 Hz. */
function thump() {
  const rand = noise(3);
  const first = lowpass(180);
  const second = lowpass(180);
  const phase = oscillator((t) => 48 + 47 * Math.exp(-t / 0.06));
  return render(0.28, 0.9, (t) => {
    const envelope = strike(t, 0.004, 0.07);
    return (0.7 * Math.sin(phase(t)) + 6 * second(first(rand()))) * envelope;
  });
}

/** The pop-out's overshoot: a rubbery squeak sweeping up from 950 to 2400 Hz with a fast wobble. */
function squeak() {
  const seconds = 0.17;
  const phase = oscillator((t) => 950 * (2_400 / 950) ** (t / seconds) * (1 + 0.035 * Math.sin(TAU * 28 * t)));
  return render(seconds, 0.5, (t) => {
    const p = phase(t);
    const envelope = Math.min(1, t / 0.012) * Math.min(1, (seconds - t) / 0.05);
    return (Math.sin(p) + 0.25 * Math.sin(2 * p)) * envelope;
  });
}

/** The Local lands: a short, higher thump than the print's. */
function bump() {
  const rand = noise(5);
  const air = lowpass(350);
  const phase = oscillator((t) => 70 + 80 * Math.exp(-t / 0.03));
  return render(0.16, 0.8, (t) => (Math.sin(phase(t)) + 2.5 * air(rand())) * strike(t, 0.002, 0.038));
}

/** A badge or Waypoints token lands: a bright plink on G6 with two faster-fading partials. */
function plink() {
  const f = 1_568;
  return render(0.32, 0.5, (t) => {
    const fundamental = Math.sin(TAU * f * t) * strike(t, 0.001, 0.09);
    const octave = 0.35 * Math.sin(TAU * 2 * f * t) * strike(t, 0.001, 0.045);
    const twelfth = 0.15 * Math.sin(TAU * 3 * f * t) * strike(t, 0.001, 0.025);
    return fundamental + octave + twelfth;
  });
}

/** An XP orb or Waypoint coin lands in the HUD (#409): a short, soft blip on E6 with a quick upward chirp; the app
 * plays it a little faster, so higher, for each landing in a row. */
function collect() {
  const phase = oscillator((t) => 1_319 * (1 + 0.12 * Math.min(1, t / 0.015)));
  return render(0.09, 0.42, (t) => (Math.sin(phase(t)) + 0.25 * Math.sin(2 * phase(t))) * strike(t, 0.001, 0.028));
}

const SOUNDS = { tick, click, thump, squeak, bump, plink, collect };

mkdirSync(OUT, { recursive: true });
for (const [name, make] of Object.entries(SOUNDS)) {
  const samples = make();
  writeFileSync(path.join(OUT, `${name}.wav`), wav(samples));
  console.log(`sfx ${name}.wav: ${Math.round((samples.length / RATE) * 1000)} ms`);
}

// Placeholders for #479's music, until the generated tracks land: a quarter second of silence each, in
// mobile/assets/music/, so the app builds and its loops run. Replace them with the real files.
const MUSIC = path.join(import.meta.dirname, "..", "..", "mobile", "assets", "music");
mkdirSync(MUSIC, { recursive: true });
const bar = new Float64Array(Math.round(0.25 * RATE));
for (const name of ["map", "ar", "develop"]) writeFileSync(path.join(MUSIC, `${name}.wav`), wav(bar));
console.log("music placeholders: map.wav, ar.wav, develop.wav (silent)");

