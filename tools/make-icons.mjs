// Draws the app icons (the "ə" on indigo) as PNG files:  node tools/make-icons.mjs
//
// Phones do not accept an SVG as a home screen icon, so the shapes are drawn
// here, without any extra library.
//
//   icons/icon-192.png, icons/icon-512.png   rounded corners, for browsers
//   icons/icon-maskable-512.png              no corners, smaller letter: the phone cuts its own shape
//   icons/apple-touch-icon.png               no corners: the iPhone rounds them itself

import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const INDIGO = [0x43, 0x38, 0xca];
const WHITE = [255, 255, 255];
const CORNER = 14 / 64; // as in the page's own icon (index.html)
const FINE = 4; // every pixel is measured at 4 × 4 points, for smooth edges

// The letter, in a square from 0 to 1 with its centre at 0.5, 0.5: a ring with
// a bar across, open at the upper left (an "e" turned upside down).
const RING = 0.235; // radius to the middle of the stroke
const STROKE = 0.085;
const BAR = 0.07;
const BAR_Y = 0.012; // the bar sits a little below the centre
const GAP_END = 136; // the opening runs from the bar up to this angle (90° is up, 180° is left)

function inLetter(x, y, size) {
  const dx = (x - 0.5) / size;
  const dy = (y - 0.5) / size;
  const far = Math.hypot(dx, dy);
  const inBar = Math.abs(dy - BAR_Y) <= BAR / 2 && far <= RING;
  if (inBar) return true;
  if (Math.abs(far - RING) > STROKE / 2) return false;
  const angle = (Math.atan2(-dy, dx) * 180) / Math.PI; // -180…180, counted anticlockwise
  const inGap = angle > GAP_END && dy < BAR_Y - BAR / 2; // the stroke ends level with the top of the bar
  return !inGap;
}

function inCorners(x, y) {
  const nearX = Math.min(x, 1 - x);
  const nearY = Math.min(y, 1 - y);
  if (nearX >= CORNER || nearY >= CORNER) return true;
  return Math.hypot(CORNER - nearX, CORNER - nearY) <= CORNER;
}

function draw(pixels, { rounded, letterSize }) {
  const data = Buffer.alloc(pixels * pixels * 4);
  for (let py = 0; py < pixels; py++) {
    for (let px = 0; px < pixels; px++) {
      let inside = 0;
      let white = 0;
      for (let sy = 0; sy < FINE; sy++) {
        for (let sx = 0; sx < FINE; sx++) {
          const x = (px + (sx + 0.5) / FINE) / pixels;
          const y = (py + (sy + 0.5) / FINE) / pixels;
          if (rounded && !inCorners(x, y)) continue;
          inside++;
          if (inLetter(x, y, letterSize)) white++;
        }
      }
      const at = (py * pixels + px) * 4;
      const share = inside ? white / inside : 0;
      for (let c = 0; c < 3; c++) data[at + c] = Math.round(INDIGO[c] + (WHITE[c] - INDIGO[c]) * share);
      data[at + 3] = Math.round((255 * inside) / (FINE * FINE));
    }
  }
  return data;
}

function chunk(type, body) {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(body.length);
  const named = Buffer.concat([Buffer.from(type, 'latin1'), body]);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc32(named));
  return Buffer.concat([head, named, sum]);
}

/** A PNG file from `pixels` × `pixels` points of red, green, blue and opacity. */
function png(pixels, data) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(pixels, 0);
  header.writeUInt32BE(pixels, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits per colour, with opacity
  const rows = Buffer.alloc((pixels * 4 + 1) * pixels);
  for (let y = 0; y < pixels; y++) data.copy(rows, y * (pixels * 4 + 1) + 1, y * pixels * 4, (y + 1) * pixels * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const ICONS = [
  ['icon-192.png', 192, { rounded: true, letterSize: 1 }],
  ['icon-512.png', 512, { rounded: true, letterSize: 1 }],
  ['icon-maskable-512.png', 512, { rounded: false, letterSize: 0.8 }],
  ['apple-touch-icon.png', 180, { rounded: false, letterSize: 1 }],
];

const folder = new URL('../icons/', import.meta.url);
mkdirSync(folder, { recursive: true });
for (const [name, pixels, how] of ICONS) {
  const file = png(pixels, draw(pixels, how));
  writeFileSync(new URL(name, folder), file);
  console.log(`icons/${name}  ${pixels} × ${pixels}, ${file.length} bytes`);
}
