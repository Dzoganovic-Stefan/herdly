// Run with: npx tsx scripts/make-dev-icons.ts
// Makes the icons of the development build (assets/dev/*.png) from the real
// ones in assets/. The result is committed, so you only run this again when
// the real icons change. app.config.js picks them for HERDLY_VARIANT != release.
//
// Two changes, so the dev app cannot be mistaken for the real one:
//  1. the colours are turned warm (red and blue swapped: the blue becomes amber),
//  2. a dark brown bar with the letters DEV sits in the lower middle (inside the
//     area Android never crops from an adaptive icon).
// Plain PNG work with Node's zlib, because no image library is installed.

import { deflateSync, inflateSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

type Image = { w: number; h: number; px: Uint8Array }; // RGBA, 4 bytes a pixel

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function readPng(path: string): Image {
  const f = readFileSync(path);
  const w = f.readUInt32BE(16), h = f.readUInt32BE(20);
  const depth = f[24], colorType = f[25], interlace = f[28];
  if (depth !== 8 || interlace !== 0 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`${path}: only 8-bit RGB/RGBA PNG without interlacing is supported`);
  }
  const channels = colorType === 6 ? 4 : 3;
  const idat: Buffer[] = [];
  for (let p = 8; p < f.length; ) {
    const len = f.readUInt32BE(p), type = f.toString('latin1', p + 4, p + 8);
    if (type === 'IDAT') idat.push(f.subarray(p + 8, p + 8 + len));
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * channels;
  const out = new Uint8Array(w * h * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    const line = new Uint8Array(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? line[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) {
        const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = (line[i] + add) & 0xff;
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      out[o] = line[x * channels]; out[o + 1] = line[x * channels + 1]; out[o + 2] = line[x * channels + 2];
      out[o + 3] = channels === 4 ? line[x * channels + 3] : 255;
    }
    prev = line;
  }
  return { w, h, px: out };
}

function writePng(path: string, img: Image): void {
  const raw = Buffer.alloc((img.w * 4 + 1) * img.h); // filter 0 on every line
  for (let y = 0; y < img.h; y++) {
    raw.set(img.px.subarray(y * img.w * 4, (y + 1) * img.w * 4), y * (img.w * 4 + 1) + 1);
  }
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, 'latin1');
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.w, 0); ihdr.writeUInt32BE(img.h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bit, RGBA
  writeFileSync(path, Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]));
}

// Blue becomes amber, light blue becomes cream.
function warm(img: Image): void {
  for (let i = 0; i < img.px.length; i += 4) {
    const r = img.px[i];
    img.px[i] = img.px[i + 2];
    img.px[i + 2] = r;
  }
}

// 5x7 letters, one string per row.
const GLYPHS: Record<string, string[]> = {
  D: ['1110 0', '1001 0', '1000 1', '1000 1', '1000 1', '1001 0', '1110 0'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  V: ['10001', '10001', '10001', '10001', '01010', '01010', '00100'],
};

// A rounded dark-brown bar with DEV in cream. `knockout` cuts the letters out
// (transparent) instead, for the one-colour Android themed icon.
function drawBadge(img: Image, cx: number, cy: number, width: number, knockout: boolean): void {
  const height = Math.round(width * 0.34);
  const radius = height / 2;
  const left = cx - width / 2, top = cy - height / 2;
  const cell = Math.floor((height * 0.56) / 7); // size of one dot of a letter
  const textW = (5 * 3 + 2 * 2) * cell; // three letters of 5 dots, two gaps of 2
  const textL = Math.round(cx - textW / 2), textT = Math.round(cy - (7 * cell) / 2);

  const inLetters = (x: number, y: number): boolean => {
    const gx = Math.floor((x - textL) / cell), gy = Math.floor((y - textT) / cell);
    if (gy < 0 || gy > 6 || gx < 0 || gx >= 19) return false;
    const letter = 'DEV'[Math.floor(gx / 7)];
    const col = gx % 7;
    if (col > 4) return false;
    return GLYPHS[letter][gy].replace(/ /g, '')[col] === '1';
  };

  for (let y = Math.floor(top); y <= Math.ceil(top + height); y++) {
    for (let x = Math.floor(left); x <= Math.ceil(left + width); x++) {
      // inside a rounded rectangle: distance to the segment between the two end centres
      const sx = Math.min(Math.max(x, left + radius), left + width - radius);
      const d = Math.hypot(x - sx, y - cy);
      if (d > radius) continue;
      const o = (y * img.w + x) * 4;
      if (inLetters(x, y)) {
        if (knockout) { img.px[o + 3] = 0; continue; }
        img.px.set([251, 243, 234, 255], o); // cream, the app's background colour
      } else {
        img.px.set([91, 58, 30, 255], o); // dark brown
      }
    }
  }
}

mkdirSync('assets/dev', { recursive: true });
// [source, target, badge centre x, centre y, badge width, knockout]
const jobs: [string, string, number, number, number, boolean][] = [
  ['assets/icon.png', 'assets/dev/icon.png', 512, 800, 520, false],
  ['assets/android-icon-foreground.png', 'assets/dev/android-icon-foreground.png', 256, 372, 210, false],
  ['assets/android-icon-background.png', 'assets/dev/android-icon-background.png', -1, -1, 0, false],
  ['assets/android-icon-monochrome.png', 'assets/dev/android-icon-monochrome.png', 216, 318, 180, true],
];
for (const [from, to, cx, cy, width, knockout] of jobs) {
  const img = readPng(from);
  const mono = from.includes('monochrome');
  if (!mono) warm(img); // the themed icon is one colour anyway
  if (width > 0) {
    if (mono) {
      // opaque bar first (the themed icon only uses transparency), then letters knocked out
      drawBadge(img, cx, cy, width, false);
      for (let i = 0; i < img.px.length; i += 4) if (img.px[i + 3] === 255 && img.px[i] === 251) img.px[i + 3] = 0;
    } else drawBadge(img, cx, cy, width, knockout);
  }
  writePng(to, img);
  console.log(`wrote ${to}`);
}
