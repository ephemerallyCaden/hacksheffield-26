// Turns stand-in photos into fixture snapshots for #13: longest side 1024 px, JPEG, all metadata (EXIF, GPS)
// dropped. Human-run; nothing here runs in the gate.
//
//   node pipeline/prepare-snapshots.mjs <photo> <name> [<photo> <name> …]
//   e.g. node pipeline/prepare-snapshots.mjs ~/Pictures/IMG_0412.jpg traffic-cone
//
// Writes fixtures/snapshots/<name>.jpg. Never use a photo with a person in it (the repo is public).
import { mkdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const args = process.argv.slice(2);
if (args.length === 0 || args.length % 2 !== 0) {
  console.error("usage: node pipeline/prepare-snapshots.mjs <photo> <name> [<photo> <name> …]");
  process.exit(2);
}
const outDir = path.join("fixtures", "snapshots");
mkdirSync(outDir, { recursive: true });

for (let i = 0; i < args.length; i += 2) {
  const [input, name] = [args[i], args[i + 1]];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
    console.error(`${name}: name must be kebab-case, e.g. traffic-cone`);
    process.exit(2);
  }
  const out = path.join(outDir, `${name}.jpg`);
  // sharp drops all metadata unless .withMetadata() is called, so EXIF and GPS never reach the output.
  const info = await sharp(input)
    .rotate()
    .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toFile(out);
  console.log(`${out}: ${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB`);
}
