// Run with: npx tsx scripts/make-icons.ts   (then: npx tsx scripts/make-dev-icons.ts)
// Draws the real app icons (assets/*.png): the cow head from src/components/Icon.tsx
// in `primary` (#7A3E12) on `background` (#FBF3EA), see docs/design-system.md.
// The result is committed, so you only run this when the artwork changes.
//
//   icon.png                       1024, opaque (iOS and the fallback icon)
//   android-icon-foreground.png     512, cow on transparent, inside the adaptive safe area
//   android-icon-background.png     512, plain background colour
//   android-icon-monochrome.png     432, cow only (the themed icon uses transparency only)
//   splash-icon.png                1024, cow on transparent (app.json gives the splash its background)
//   favicon.png                      48, cow on the background colour (web)
//
// No image library is installed, so the cow is drawn here: its path is flattened to short
// straight segments and every pixel is coloured by its distance to the nearest segment
// (a stroke with round caps and joins, edges smoothed over one pixel).

import { COW_PATHS, COW_STROKE } from './cowShape';
import { writePng, type Image } from './png';

const PRIMARY: [number, number, number] = [0x7a, 0x3e, 0x12];
const BACKGROUND: [number, number, number] = [0xfb, 0xf3, 0xea];

type Seg = [number, number, number, number];

// Turns the SVG path text into straight segments. Only the commands the cow uses.
function flatten(d: string): Seg[] {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+/g) ?? [];
  const segs: Seg[] = [];
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0;
  let lastC: [number, number] | null = null; // last cubic control point, for 's'
  const num = () => parseFloat(tokens[i++]);
  const line = (nx: number, ny: number) => { segs.push([x, y, nx, ny]); x = nx; y = ny; };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    const prevC = lastC;
    lastC = null;
    switch (cmd.toLowerCase()) {
      case 'm': x = ox + num(); y = oy + num(); sx = x; sy = y; cmd = rel ? 'l' : 'L'; break;
      case 'l': line(ox + num(), oy + num()); break;
      case 'h': line(rel ? x + num() : num(), y); break;
      case 'v': line(x, rel ? y + num() : num()); break;
      case 'z': line(sx, sy); break;
      case 'c': case 's': {
        let x1: number, y1: number;
        if (cmd.toLowerCase() === 'c') { x1 = ox + num(); y1 = oy + num(); }
        else { x1 = prevC ? 2 * x - prevC[0] : x; y1 = prevC ? 2 * y - prevC[1] : y; }
        const x2 = ox + num(), y2 = oy + num(), x3 = ox + num(), y3 = oy + num();
        const x0 = x, y0 = y;
        for (let k = 1; k <= 24; k++) {
          const t = k / 24, u = 1 - t;
          line(
            u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
            u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
          );
        }
        lastC = [x2, y2];
        break;
      }
      default: throw new Error(`path command '${cmd}' is not supported`);
    }
  }
  return segs;
}

const SEGMENTS: Seg[] = COW_PATHS.flatMap(flatten);

// The cow spans x 3.5..20.5, y 5..19 (centre 12,12), so it is centred on the 24 box.
// `scale` is pixels per drawing unit. This is how far the artwork reaches from the centre,
// stroke included, in drawing units; it is checked against the adaptive icon's safe circle.
function reach(): number {
  let far = 0;
  for (const [a, b, c, d] of SEGMENTS) far = Math.max(far, Math.hypot(a - 12, b - 12), Math.hypot(c - 12, d - 12));
  return far + COW_STROKE / 2;
}

type Fill = { color: [number, number, number]; background: [number, number, number] | null };

function render(size: number, scale: number, fill: Fill): Image {
  const px = new Uint8Array(size * size * 4);
  const half = (COW_STROKE * scale) / 2;
  const off = size / 2 - 12 * scale;
  const segs = SEGMENTS.map(([a, b, c, d]) => [a * scale + off, b * scale + off, c * scale + off, d * scale + off]);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      let dist = Infinity;
      for (const [x1, y1, x2, y2] of segs) {
        const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
        const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((cx - x1) * dx + (cy - y1) * dy) / len2));
        const d = Math.hypot(cx - (x1 + t * dx), cy - (y1 + t * dy));
        if (d < dist) dist = d;
      }
      const cover = Math.min(1, Math.max(0, half - dist + 0.5)); // 1 inside, 0 outside, smooth edge
      const o = (y * size + x) * 4;
      if (fill.background) {
        for (let k = 0; k < 3; k++) px[o + k] = Math.round(fill.background[k] * (1 - cover) + fill.color[k] * cover);
        px[o + 3] = 255;
      } else {
        px.set(fill.color, o);
        px[o + 3] = Math.round(cover * 255);
      }
    }
  }
  return { w: size, h: size, px };
}

// Android's adaptive icon is a 108 dp canvas of which only the middle 66 dp circle is
// always visible (the launcher masks the rest). Keep the whole cow inside that circle.
const SAFE_RADIUS = 0.5 * (66 / 108);
function adaptiveScale(size: number): number {
  return Math.floor(((size * SAFE_RADIUS * 0.96) / reach()) * 100) / 100; // 4 % margin
}

// Scale at which the cow's outline (17 units wide plus the stroke) fills `share` of the canvas.
const widthScale = (size: number, share: number) => (size * share) / (17 + COW_STROKE);

function main() {
  const fg = adaptiveScale(512), mono = adaptiveScale(432);
  writePng('assets/icon.png', render(1024, widthScale(1024, 0.62), { color: PRIMARY, background: BACKGROUND }), true);
  writePng('assets/android-icon-foreground.png', render(512, fg, { color: PRIMARY, background: null }));
  writePng('assets/android-icon-monochrome.png', render(432, mono, { color: [0, 0, 0], background: null }));
  writePng('assets/splash-icon.png', render(1024, widthScale(1024, 0.7), { color: PRIMARY, background: null }));
  writePng('assets/favicon.png', render(48, widthScale(48, 0.84), { color: PRIMARY, background: BACKGROUND }));
  const flat = new Uint8Array(512 * 512 * 4);
  for (let i = 0; i < flat.length; i += 4) flat.set([...BACKGROUND, 255], i);
  writePng('assets/android-icon-background.png', { w: 512, h: 512, px: flat }, true);
  console.log(`wrote the six real icons (adaptive: ${fg} px per unit, the cow reaches ${(reach() * fg).toFixed(0)} px of a ${(512 * SAFE_RADIUS).toFixed(0)} px safe radius)`);
}

main();
