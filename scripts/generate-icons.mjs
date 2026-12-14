// Erzeugt die App-Icons (SVG + PNG) für Spark – ohne externe Abhängigkeiten.
// Aufruf: node scripts/generate-icons.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { join } from "node:path";

const OUT = join(process.cwd(), "public", "icons");
mkdirSync(OUT, { recursive: true });

const BG = [9, 9, 11];
const TOP = [253, 230, 138]; // amber-200
const BOTTOM = [245, 158, 11]; // amber-500

// 4-zackiger Funke (superellipsenartiger Astroid)
function sparkle(cx, cy, r, n = 360, p = 3.6) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const c = Math.cos(t), s = Math.sin(t);
    pts.push([cx + r * Math.sign(c) * Math.abs(c) ** p, cy + r * Math.sign(s) * Math.abs(s) ** p]);
  }
  return pts;
}

function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inRoundRect(x, y, size, radius) {
  if (radius <= 0) return x >= 0 && y >= 0 && x <= size && y <= size;
  const rx = Math.min(Math.max(x, radius), size - radius);
  const ry = Math.min(Math.max(y, radius), size - radius);
  return (x - rx) ** 2 + (y - ry) ** 2 <= radius ** 2;
}

/** Glyph-Geometrie in Einheiten 0..1 */
function shapes(scale) {
  const c = 0.5;
  return [
    sparkle(c - 0.04 * scale, c + 0.04 * scale, 0.37 * scale),
    sparkle(c + 0.25 * scale, c - 0.25 * scale, 0.13 * scale),
  ];
}

function render(size, { radius, scale }) {
  const SS = 4;
  const px = Buffer.alloc(size * size * 4);
  const polys = shapes(scale).map((poly) => poly.map(([x, y]) => [x * size, y * size]));
  const rad = radius * size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let bgCov = 0, fgCov = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const fx = x + (sx + 0.5) / SS, fy = y + (sy + 0.5) / SS;
          if (!inRoundRect(fx, fy, size, rad)) continue;
          bgCov++;
          if (polys.some((p) => inPoly(fx, fy, p))) fgCov++;
        }
      }
      const total = SS * SS;
      const a = bgCov / total;
      const f = bgCov ? fgCov / bgCov : 0;
      const g = y / size;
      const fg = TOP.map((v, i) => v + (BOTTOM[i] - v) * g);
      const o = (y * size + x) * 4;
      for (let i = 0; i < 3; i++) px[o + i] = Math.round(BG[i] * (1 - f) + fg[i] * f);
      px[o + 3] = Math.round(a * 255);
    }
  }
  return encodePng(size, size, px);
}

/** Monochromes Badge (weiß auf transparent) für Android-Benachrichtigungen. */
function renderBadge(size) {
  const SS = 4;
  const px = Buffer.alloc(size * size * 4);
  const polys = shapes(1.15).map((poly) => poly.map(([x, y]) => [x * size, y * size]));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let cov = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const fx = x + (sx + 0.5) / SS, fy = y + (sy + 0.5) / SS;
          if (polys.some((p) => inPoly(fx, fy, p))) cov++;
        }
      }
      const o = (y * size + x) * 4;
      px[o] = px[o + 1] = px[o + 2] = 255;
      px[o + 3] = Math.round((cov / (SS * SS)) * 255);
    }
  }
  return encodePng(size, size, px);
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function svg() {
  const S = 512;
  const path = (poly) =>
    "M" + poly.filter((_, i) => i % 3 === 0).map(([x, y]) => `${(x * S).toFixed(1)} ${(y * S).toFixed(1)}`).join("L") + "Z";
  const [a, b] = shapes(1);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs>
  <rect width="${S}" height="${S}" rx="${S * 0.22}" fill="#09090b"/>
  <path fill="url(#g)" d="${path(a)} ${path(b)}"/>
</svg>
`;
}

const targets = [
  ["icon-192.png", 192, { radius: 0.22, scale: 1 }],
  ["icon-512.png", 512, { radius: 0.22, scale: 1 }],
  ["icon-maskable-192.png", 192, { radius: 0, scale: 0.72 }],
  ["icon-maskable-512.png", 512, { radius: 0, scale: 0.72 }],
  ["apple-touch-icon.png", 180, { radius: 0, scale: 0.86 }],
  ["favicon-32.png", 32, { radius: 0.22, scale: 1.1 }],
];
for (const [name, size, opts] of targets) {
  writeFileSync(join(OUT, name), render(size, opts));
  console.log("✓", name);
}
writeFileSync(join(OUT, "badge-72.png"), renderBadge(72));
console.log("✓ badge-72.png");
writeFileSync(join(OUT, "icon.svg"), svg());
console.log("✓ icon.svg");
