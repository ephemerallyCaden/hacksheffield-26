import { crc32, deflateSync, inflateSync } from "node:zlib";

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS = { 2: 3, 3: 1, 6: 4 }; // PNG colour type → bytes per pixel at 8 bits: RGB, palette, RGBA

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** An 8-bit PNG of colour `type` from `pixels` (CHANNELS[type] bytes each), every row unfiltered. */
function encode(width, height, type, pixels, extra = []) {
  const stride = width * CHANNELS[type];
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) raw.set(pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, type, 0, 0, 0], 8); // 8 bits per channel, no interlace
  return Buffer.concat([SIGNATURE, chunk("IHDR", header), ...extra, chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/** An RGB PNG. */
export const encodePng = (width, height, rgb) => encode(width, height, 2, rgb);

/** An RGBA PNG. */
export const encodeRgbaPng = (width, height, rgba) => encode(width, height, 6, rgba);

/** "#rrggbb" as [r, g, b] bytes. */
export function hexBytes(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A PNG of RGB pixels: a palette PNG, far smaller, when they use at most 256 colours, else an RGB one. */
export function encodeIndexedPng(width, height, rgb) {
  const index = new Map();
  const indices = new Uint8Array(width * height);
  for (let i = 0; i < indices.length; i++) {
    const colour = (rgb[i * 3] << 16) | (rgb[i * 3 + 1] << 8) | rgb[i * 3 + 2];
    if (!index.has(colour)) {
      if (index.size === 256) return encodePng(width, height, rgb);
      index.set(colour, index.size);
    }
    indices[i] = index.get(colour);
  }
  const palette = Buffer.alloc(index.size * 3);
  for (const [colour, at] of index) palette.set([colour >> 16, (colour >> 8) & 255, colour & 255], at * 3);
  return encode(width, height, 3, indices, [chunk("PLTE", palette)]);
}

/** Decodes an 8-bit, non-interlaced RGB, palette or RGBA PNG to { width, height, rgb, rgba }, opaque but for RGBA. */
export function decodePng(bytes) {
  const file = Buffer.from(bytes);
  if (!file.subarray(0, 8).equals(SIGNATURE)) throw new Error("not a PNG");
  let width = 0;
  let height = 0;
  let type = 0;
  let palette = Buffer.alloc(0);
  const idat = [];
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at);
    const kind = file.toString("ascii", at + 4, at + 8);
    const data = file.subarray(at + 8, at + 8 + length);
    if (kind === "IHDR") {
      [width, height, type] = [data.readUInt32BE(0), data.readUInt32BE(4), data[9]];
      if (data[8] !== 8 || data[12] !== 0 || !CHANNELS[type]) throw new Error("only 8-bit, non-interlaced RGB, palette or RGBA PNGs");
    } else if (kind === "PLTE") palette = data;
    else if (kind === "IDAT") idat.push(data);
    at += 12 + length;
  }
  const channels = CHANNELS[type];
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const data = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    if (filter === 0) {
      data.set(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), y * stride);
      continue;
    }
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? data[y * stride + x - channels] : 0;
      const up = y ? data[(y - 1) * stride + x] : 0;
      const corner = y && x >= channels ? data[(y - 1) * stride + x - channels] : 0;
      const p = left + up - corner;
      const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const paeth = pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
      data[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + [0, left, up, (left + up) >> 1, paeth][filter]) & 255;
    }
  }
  const rgb = new Uint8Array(width * height * 3);
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    for (let c = 0; c < 3; c++) rgb[i * 3 + c] = rgba[i * 4 + c] = type === 3 ? palette[data[i] * 3 + c] : data[i * channels + c];
    rgba[i * 4 + 3] = type === 6 ? data[i * 4 + 3] : 255;
  }
  return { width, height, rgb, rgba };
}
