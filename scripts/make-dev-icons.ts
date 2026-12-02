// Run with: npx tsx scripts/make-dev-icons.ts
// Makes the icons of the development build (assets/dev/*.png) from the real
// ones in assets/. The result is committed, so you only run this again when
// the real icons change. app.config.js picks them for HERDLY_VARIANT != release.
//
// Two changes, so the dev app cannot be mistaken for the real one:
//  1. the colours are changed (red and blue swapped: brown becomes blue),
//  2. a dark brown bar with the letters DEV sits in the lower middle (inside the
//     area Android never crops from an adaptive icon).
// Plain PNG work with Node's zlib (scripts/png.ts), because no image library is installed.

import { mkdirSync } from 'node:fs';
import { readPng, writePng, type Image } from './png';

// Red and blue swapped: the real icon's brown turns dark blue and its cream turns pale
// blue, so the dev app is plainly another colour.
function swapRedBlue(img: Image): void {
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
  if (!mono) swapRedBlue(img); // the themed icon is one colour anyway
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
