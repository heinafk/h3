// `node fork/icons/generate.ts [outDir]` writes H3's placeholder icons ("H3" on a dark square)
// here, deterministically and with no dependencies; Rebrand's swap rules copy them over Upstream's.
// Sizes follow Upstream's scripts/export-brand-icons.ts plus the macOS pre-Tahoe 1024 (824 body
// inset 100), which the dev launcher turns into an .icns with macOS's sips and iconutil.

import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeZlib from "node:zlib";

// "H3" as blocky glyphs in a 128 x 128 box (x 18-110, y 36-92), as [left, top, right, bottom].
const GLYPH_RECTS: readonly (readonly [number, number, number, number])[] = [
  [18, 36, 30, 92],
  [48, 36, 60, 92],
  [30, 58, 48, 70],
  [68, 36, 110, 48],
  [98, 36, 110, 92],
  [74, 58, 98, 70],
  [68, 80, 110, 92],
];
// The same glyphs as one SVG path; the web wordmark uses it too (fork/rebrand.ts).
export const H3_GLYPH_PATH =
  "M18 36h12v22h18V36h12v56H48V70H30v22H18zM68 36h42v56H68V80h30V70H74V58h24V48H68z";

const BACKGROUND = [17, 17, 20] as const; // near-black
const FOREGROUND = [255, 255, 255] as const;
const SAMPLES = 4; // per axis, for anti-aliasing
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

interface Tile {
  readonly size: number;
  // The dark body: inset from the canvas edge, with rounded corners (0 = full-bleed square).
  readonly inset: number;
  readonly radius: number;
}

function insideBody(tile: Tile, x: number, y: number): boolean {
  const { size, inset, radius } = tile;
  if (x < inset || y < inset || x > size - inset || y > size - inset) return false;
  if (radius === 0) return true;
  const cx = Math.min(Math.max(x, inset + radius), size - inset - radius);
  const cy = Math.min(Math.max(y, inset + radius), size - inset - radius);
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

function render(tile: Tile): Buffer {
  const { size, inset } = tile;
  const body = size - 2 * inset;
  // Small icons fill more of the tile so the glyphs stay legible.
  const scale = ((size <= 32 ? 1.15 : 0.9) * body) / 128;
  const offset = inset + (body - 128 * scale) / 2;
  const rects = GLYPH_RECTS.map(([left, top, right, bottom]) => [
    offset + left * scale,
    offset + top * scale,
    offset + right * scale,
    offset + bottom * scale,
  ]);
  const rowLength = size * 4 + 1;
  const raw = Buffer.alloc(rowLength * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let bodyHits = 0;
      let glyphHits = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const px = x + (sx + 0.5) / SAMPLES;
          const py = y + (sy + 0.5) / SAMPLES;
          if (!insideBody(tile, px, py)) continue;
          bodyHits++;
          if (rects.some(([l, t, r, b]) => px >= l && px < r && py >= t && py < b)) glyphHits++;
        }
      }
      const at = y * rowLength + 1 + x * 4;
      if (bodyHits === 0) continue;
      const glyph = glyphHits / bodyHits;
      for (let channel = 0; channel < 3; channel++) {
        raw[at + channel] = Math.round(
          BACKGROUND[channel]! * (1 - glyph) + FOREGROUND[channel]! * glyph,
        );
      }
      raw[at + 3] = Math.round((255 * bodyHits) / SAMPLES ** 2);
    }
  }
  return encodePng(size, raw);
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(NodeZlib.crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

// 8-bit RGBA, no interlace; `raw` holds each row with a leading filter byte (0, none).
function encodePng(size: number, raw: Buffer): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", NodeZlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// PNG-in-ICO, like Upstream's encodePngIco (scripts/lib/icon-export.ts).
function encodeIco(images: readonly { size: number; png: Buffer }[]): Buffer {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  for (const [index, { size, png }] of images.entries()) {
    const entry = 6 + 16 * index;
    header[entry] = size >= 256 ? 0 : size;
    header[entry + 1] = size >= 256 ? 0 : size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  }
  return Buffer.concat([header, ...images.map(({ png }) => png)]);
}

const SVG_OPEN =
  '<svg width="128" height="128" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">';
const DARK = `rgb(${BACKGROUND.join(",")})`;

// Icon Composer project: solid dark fill and one white "H3" layer (Upstream's prod layout).
const ICON_JSON = {
  fill: { solid: "display-p3:0.06667,0.06667,0.07843,1.00000" },
  groups: [
    {
      layers: [
        {
          "image-name": "text.svg",
          name: "Text",
          position: { scale: 8.5, "translation-in-points": [0, 0] },
        },
      ],
      shadow: { kind: "neutral", opacity: 0.5 },
      translucency: { enabled: true, value: 0.5 },
    },
  ],
  "supported-platforms": { circles: ["watchOS"], squares: "shared" },
};

export function generate(outDir: string): string[] {
  NodeFS.mkdirSync(outDir, { recursive: true });
  const files: Record<string, string | Buffer> = {};
  for (const size of [16, 32, 180, 192, 512, 1024]) {
    files[`h3-${size}.png`] = render({ size, inset: 0, radius: 0 });
  }
  files["h3-macos-1024.png"] = render({ size: 1024, inset: 100, radius: 185 });
  files["h3.ico"] = encodeIco(
    ICO_SIZES.map((size) => ({ size, png: render({ size, inset: 0, radius: 0 }) })),
  );
  files["text.svg"] = `${SVG_OPEN}\n  <path d="${H3_GLYPH_PATH}" fill="white"/>\n</svg>\n`;
  files["logo.svg"] =
    `${SVG_OPEN}\n  <rect width="128" height="128" rx="10" fill="${DARK}"/>\n` +
    `  <path d="${H3_GLYPH_PATH}" fill="white"/>\n</svg>\n`;
  // Stands in for Upstream's extra Icon Composer layers (backgrounds, annotations, clouds),
  // which H3's icon.json no longer references.
  files["empty-layer.svg"] = `${SVG_OPEN}\n</svg>\n`;
  // Formatted as the repo's formatter writes it (short arrays on one line), so `vp fmt` keeps it.
  files["icon.json"] = `${JSON.stringify(ICON_JSON, null, 2).replaceAll(
    /\[\n\s+([^[\]{}]+?)\n\s+\]/gu,
    (_, items: string) => `[${items.split(/,\n\s+/u).join(", ")}]`,
  )}\n`;
  for (const [name, content] of Object.entries(files)) {
    NodeFS.writeFileSync(NodePath.join(outDir, name), content);
  }
  return Object.keys(files);
}

if (import.meta.main) {
  const outDir = NodePath.resolve(process.argv[2] ?? import.meta.dirname);
  for (const name of generate(outDir)) console.log(`wrote ${NodePath.join(outDir, name)}`);
}
