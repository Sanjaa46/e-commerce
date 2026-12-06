/*
 * Generates the product pictures (docs/DECISIONS.md D-007): 3–5 per product, 4:5,
 * 1600 × 2000 JPEG, stable names public/media/products/<SKU>-<n>.jpg. Deterministic,
 * so a rebuild produces the same files. Beside each JPEG it writes WebP renditions,
 * public/media/products/r/<SKU>-<n>-<width>.webp, which next/image serves (D-019).
 * TAL-A-HT-002-2.jpg is skipped on purpose: its URL, and every rendition of it, must
 * answer 404 (docs/04 §3 "picture problems").
 *
 *   pnpm media            generate what is missing or out of date
 *   pnpm media --force    regenerate everything
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { expandImages, type ExpandedImage } from "@/lib/fixtures/catalog";
import { loadFixtures } from "@/lib/fixtures/load";
import { RENDITION_DIR, RENDITION_WIDTHS, renditionFile } from "@/lib/media/renditions";
import type { ProductFixture } from "@/lib/fixtures/schemas";
import { hash32 } from "@/lib/random";
import { backdrop, Paint, shade, softShadow, stitchLine, vignette, type Texture } from "./art";
import { drawShape, knot, type Look, type Motif, type ShapeKind } from "./shapes";

const GENERATOR_VERSION = "1";
const OUT_DIR = path.join(process.cwd(), "public", "media", "products");
const MANIFEST = path.join(OUT_DIR, ".manifest.json");
const RENDITION_OUT = path.join(process.cwd(), "public", ...RENDITION_DIR.split("/").filter(Boolean));
/** WebP renditions: q72 keeps a phone-width card near 13 KB with no visible artefacts on the grain. */
const RENDITION_QUALITY = 72;
const WIDTH = 1600;
const HEIGHT = 2000;

const SHAPES: Record<string, ShapeKind> = {
  "TAL-W-SW-001": "sweater",
  "TAL-W-SW-002": "sweater",
  "TAL-W-SW-003": "sweater",
  "TAL-W-SW-004": "turtleneck",
  "TAL-W-SW-005": "vneck",
  "TAL-W-SW-006": "relaxed",
  "TAL-W-SW-007": "sweater",
  "TAL-W-SW-008": "shortsleeve",
  "TAL-W-SW-009": "sweater",
  "TAL-W-SW-010": "sweater",
  "TAL-W-CD-001": "vcardigan",
  "TAL-W-CD-002": "longcardigan",
  "TAL-W-CD-003": "croppedcardigan",
  "TAL-W-CD-004": "beltedcardigan",
  "TAL-W-CD-005": "pocketcardigan",
  "TAL-W-CD-006": "cardigan",
  "TAL-W-CT-001": "dbcoat",
  "TAL-W-CT-002": "coat",
  "TAL-W-CT-003": "wrapcoat",
  "TAL-W-CT-004": "shortcoat",
  "TAL-W-DR-001": "dress",
  "TAL-W-DR-002": "dress",
  "TAL-W-DR-003": "turtledress",
  "TAL-W-DR-004": "shortdress",
  "TAL-M-SW-001": "mensweater",
  "TAL-M-SW-002": "vneck",
  "TAL-M-SW-003": "turtleneck",
  "TAL-M-SW-004": "quarterzip",
  "TAL-M-SW-005": "mensweater",
  "TAL-M-SW-006": "mensweater",
  "TAL-M-SW-007": "polo",
  "TAL-M-SW-008": "mensweater",
  "TAL-M-CT-001": "coat",
  "TAL-M-CT-002": "dbcoat",
  "TAL-M-CT-003": "shortcoat",
  "TAL-M-VS-001": "vest",
  "TAL-M-VS-002": "vest",
  "TAL-M-VS-003": "buttonvest",
  "TAL-K-SW-001": "kidsweater",
  "TAL-K-SW-002": "kidsweater",
  "TAL-K-CD-001": "kidscardigan",
  "TAL-K-ST-001": "hatscarf",
  "TAL-K-CT-001": "kidscoat",
  "TAL-K-DR-001": "kidsdress",
  "TAL-H-BL-001": "blanket",
  "TAL-H-BL-002": "blanket",
  "TAL-H-BL-003": "blanket",
  "TAL-H-BL-004": "throw",
  "TAL-H-PL-001": "cushion",
  "TAL-H-PL-002": "cushion",
  "TAL-H-PL-003": "cushion",
  "TAL-H-RG-001": "rug",
  "TAL-H-RG-002": "roundrug",
  "TAL-H-RG-003": "shirdeg",
  "TAL-A-SC-001": "scarf",
  "TAL-A-SC-002": "scarf",
  "TAL-A-SC-003": "wrap",
  "TAL-A-SC-004": "scarf",
  "TAL-A-SC-005": "shawl",
  "TAL-A-HT-001": "beanie",
  "TAL-A-HT-002": "pompomhat",
  "TAL-A-GL-001": "gloves",
  "TAL-A-GL-002": "mittens",
  "TAL-A-SK-001": "socks",
  "TAL-A-SK-002": "socks",
  "TAL-A-SK-003": "socks",
  "TAL-F-SL-001": "slippers",
  "TAL-F-SL-002": "soleslippers",
  "TAL-G-GC-001": "giftcard",
  "TAL-T-XX-001": "testbox",
};

const MOTIFS: Record<string, Motif> = {
  "TAL-W-SW-009": "cable",
  "TAL-W-CD-006": "cable",
  "TAL-M-SW-005": "cable",
  "TAL-M-SW-008": "mountains",
  "TAL-K-SW-002": "camel",
  "TAL-A-HT-002": "snowflake",
  "TAL-H-PL-003": "knot",
};

const DEFAULT_COLORS: Record<string, string[]> = {
  "TAL-M-VS-001": ["#9A968F"],
  "TAL-M-VS-002": ["#2E4A6B"],
  "TAL-M-VS-003": ["#B8875A"],
  "TAL-H-BL-001": ["#D9C3A5"],
  "TAL-H-BL-002": ["#B8875A"],
  "TAL-H-BL-003": ["#E6DFD2"],
  "TAL-H-BL-004": ["#9A968F"],
  "TAL-H-RG-001": ["#E9E0CF"],
  "TAL-H-RG-002": ["#CDBDA6"],
  "TAL-H-RG-003": ["#B8875A"],
  "TAL-A-SC-001": ["#B8875A"],
  "TAL-A-SK-001": ["#9A968F"],
  "TAL-A-SK-002": ["#D9A7A0"],
  "TAL-A-SK-003": ["#E6DFD2"],
  "TAL-G-GC-001": ["#1B1A24"],
  "TAL-T-XX-001": ["#D08B2C"],
};

const ACCENTS: Record<string, string> = {
  "TAL-H-RG-001": "#9E2F2A",
  "TAL-H-RG-002": "#1D6F6C",
  "TAL-H-RG-003": "#1E1E22",
  "TAL-H-PL-003": "#F4F1EA",
  "TAL-A-SC-005": "#F4F1EA",
  "TAL-H-BL-001": "#B8875A",
  "TAL-H-BL-002": "#8A5A2E",
  "TAL-H-BL-003": "#9E2F2A",
};

function textureFor(p: ProductFixture): Texture {
  if (p.category.endsWith("/palto")) return "twill";
  if (p.category.startsWith("esgii") || p.category === "ger-akhui/esgii-khivs") return "felt";
  if (p.sku === "TAL-H-PL-001" || p.sku === "TAL-H-PL-003") return "felt";
  if (p.category === "ger-akhui/khunjil") return "weave";
  if (Number(p.gauge ?? 12) >= 14) return "fine";
  return "knit";
}

function colorsFor(p: ProductFixture, table: Record<string, { hex: string }>): string[] {
  if (p.options.colors?.length) return p.options.colors.map((c) => table[c]!.hex);
  return DEFAULT_COLORS[p.sku] ?? ["#B8875A"];
}

function lookFor(p: ProductFixture, color: string, table: Record<string, { hex: string }>): Look {
  const colors = colorsFor(p, table);
  const other = colors.find((c) => c !== color);
  const accent =
    ACCENTS[p.sku] ??
    (other && Math.abs(hash32(other) % 2) === 0 ? other : shade(color, color === "#F4F1EA" ? -0.55 : 0.55));
  return { base: color, accent, texture: textureFor(p), gauge: Number(p.gauge ?? 12), motif: MOTIFS[p.sku] ?? null };
}

const KIDS: Partial<Record<ShapeKind, number>> = {
  kidsweater: 290,
  kidscardigan: 290,
  kidsdress: 290,
  kidscoat: 187.5,
};

/**
 * Where a garment's outline is highest above the back of its neck, in shape space (shapes.ts):
 * the collar of a turtleneck, the hood of a child's coat. Kids' pieces are drawn at 0.78
 * from (110, 226.6).
 */
function garmentTop(shape: ShapeKind): { neck: number; top: number; scale: number } {
  const kid = KIDS[shape];
  if (kid !== undefined) return { neck: 226.6 + 286 * 0.78, top: 226.6 + kid * 0.78, scale: 0.78 };
  const top =
    shape === "turtleneck" || shape === "turtledress"
      ? 205
      : shape === "quarterzip"
        ? 240
        : shape === "shortcoat"
          ? 250
          : shape.endsWith("coat")
            ? 282
            : 290;
  return { neck: 286, top, scale: 1 };
}

/** A wooden hanger whose bar sits below the shoulder line; `at` maps shape y to picture y. */
function hangerSvg(shape: ShapeKind, at: (y: number) => number): string {
  const g = garmentTop(shape);
  const apex = at(g.neck);
  const base = at(Math.min(g.top, g.neck) - 4);
  const half = 170 * g.scale;
  const drop = 60 * g.scale;
  const hook = `M 500 ${base - 40} C 500 ${base - 70}, 530 ${base - 75}, 530 ${base - 55} C 530 ${base - 35}, 500 ${base - 30}, 500 ${base} L 500 ${apex}`;
  return `<path d="M ${500 - half} ${apex + drop} L 500 ${apex} L ${500 + half} ${apex + drop} Z" fill="none" stroke="#7A5A3E" stroke-width="14" stroke-linejoin="round"/><path d="${hook}" fill="none" stroke="#8C8578" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function svgDoc(defs: string[], body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 1000 1250"><defs>${defs.join("")}</defs>${body}</svg>`;
}

/** One picture: front, close-up, on a hanger / in a room, folded stack, or swatches. */
export function pictureSvg(p: ProductFixture, image: ExpandedImage, table: Record<string, { hex: string }>): string {
  const seed = hash32(`${p.sku}:${image.n}`);
  const paint = new Paint(seed);
  const colors = colorsFor(p, table);
  const shape = SHAPES[p.sku] ?? "sweater";
  const primary = colors[(image.n - 1) % colors.length] ?? colors[0]!;
  const look = lookFor(p, image.kind === "front" ? colors[0]! : primary, table);

  if (image.kind === "detail") {
    // Close-up of the knit, weave or felt, with the ТАЛ stitch on felt goods.
    const tex = paint.texture(look.texture, look.base, look.gauge, look.texture === "felt" ? 2.5 : 3);
    const band =
      look.texture === "knit" || look.texture === "fine" || look.texture === "cable"
        ? `<rect y="900" width="1000" height="350" fill="${paint.rib(look.base, 34)}"/>`
        : "";
    const thread =
      look.texture === "felt" || shape === "giftcard"
        ? stitchLine("M 80 760 C 300 720, 640 800, 920 740", shade(look.base, 0.45), 9)
        : "";
    const motif = look.motif === "cable" ? "" : look.motif === "knot" ? knot(look.accent, 500, 520, 4, 9) : "";
    return svgDoc(
      paint.defs,
      `<rect width="1000" height="1250" fill="${tex}"/>${band}${motif}${thread}${vignette(paint)}`,
    );
  }

  if (image.kind === "swatch") {
    // Yarn balls (or felt squares) in every colourway.
    const items = colors.slice(0, 6);
    const cols = items.length <= 3 ? items.length : Math.ceil(items.length / 2);
    const rows = Math.ceil(items.length / cols);
    const cell = Math.min(260, 820 / cols);
    const parts = items.map((c, i) => {
      const cx = 500 - ((cols - 1) * cell) / 2 + (i % cols) * cell;
      const cy = 640 - ((rows - 1) * cell) / 2 + Math.floor(i / cols) * cell;
      const r = cell * 0.4;
      const tex = paint.texture(look.texture === "felt" ? "felt" : "knit", c, 9, 0.8);
      if (look.texture === "felt")
        return `<rect x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" rx="4" fill="${tex}"/>${stitchLine(`M ${cx - r + 14} ${cy + r - 16} H ${cx + r - 14}`, shade(c, 0.4), 3)}`;
      const arcs = [0.35, 0.6, 0.85]
        .map(
          (k) =>
            `<path d="M ${cx - r * k} ${cy - r * 0.2} C ${cx - r * 0.2} ${cy - r * k}, ${cx + r * 0.3} ${cy - r * k}, ${cx + r * k} ${cy + r * 0.1}" fill="none" stroke="${shade(c, -0.25)}" stroke-width="5" opacity=".6"/>`,
        )
        .join("");
      return `${softShadow(paint, cx, cy + r * 0.95, r * 0.9, r * 0.18, 0.35)}<circle cx="${cx}" cy="${cy}" r="${r}" fill="${tex}"/>${arcs}<circle cx="${cx - r * 0.35}" cy="${cy - r * 0.35}" r="${r * 0.3}" fill="#fff" opacity=".12"/>`;
    });
    return svgDoc(paint.defs, `${backdrop(paint, colors[0]!, seed, 1250)}${parts.join("")}`);
  }

  if (image.kind === "folded") {
    // A folded stack of the colourways on a table.
    const stack = colors.slice(0, 3).reverse();
    const layers = stack.map((c, i) => {
      const y =
        860 -
        (stack.length - 1 - i) * 0 -
        i * 0 +
        (stack.length - 1 - i) * -118 +
        (stack.length - 1) * 118 -
        (stack.length - 1) * 118;
      const top = 880 - (i + 1) * 120;
      void y;
      const tex = paint.texture(look.texture, c, look.gauge);
      const d = `M 240 ${top} Q 500 ${top - 14} 760 ${top} L 770 ${top + 112} Q 500 ${top + 124} 230 ${top + 112} Z`;
      return `<path d="${d}" fill="${tex}"/><path d="${d}" fill="${paint.linear(
        [
          [0, "#fff", 0.12],
          [0.6, "#fff", 0],
          [1, "#000", 0.22],
        ],
        true,
      )}"/><path d="M 238 ${top + 40} Q 500 ${top + 28} 762 ${top + 40}" stroke="${shade(c, -0.3)}" stroke-width="4" fill="none" opacity=".5"/>`;
    });
    const table2 = `<rect y="880" width="1000" height="370" fill="${paint.linear(
      [
        [0, "#8A6A4C", 1],
        [1, "#6E5235", 1],
      ],
      true,
    )}"/><path d="M0 880 H1000" stroke="#5E432D" stroke-width="3"/>`;
    return svgDoc(
      paint.defs,
      `${backdrop(paint, colors[0]!, seed, 880)}${table2}${softShadow(paint, 500, 890, 330, 26, 0.4)}${layers.join("")}`,
    );
  }

  const drawn = drawShape(paint, shape, look);
  if (image.kind === "body" && (shape === "rug" || shape === "roundrug" || shape === "shirdeg")) {
    // A rug reads as a rug when it lies on the floor, seen at an angle.
    return svgDoc(
      paint.defs,
      `${backdrop(paint, "#B8875A", seed + 1, 560)}${softShadow(paint, 520, 930, 470, 110, 0.3)}<g transform="translate(530 900) skewX(-16) scale(1.3 0.5) translate(-500 -625)">${drawn.svg}</g>${vignette(paint)}`,
    );
  }
  if (image.kind === "body") {
    // On a wooden hanger (clothes) or simply staged on a deeper backdrop.
    const clothes = ![
      "blanket",
      "throw",
      "scarf",
      "wrap",
      "shawl",
      "cushion",
      "rug",
      "roundrug",
      "shirdeg",
      "beanie",
      "pompomhat",
      "gloves",
      "mittens",
      "socks",
      "slippers",
      "soleslippers",
      "giftcard",
      "testbox",
      "hatscarf",
    ].includes(shape);
    const top = clothes ? 40 : 30;
    // The hanger hangs inside the garment, drawn behind it: only the hook shows above the
    // neckline, collar or hood.
    const hanger = clothes ? hangerSvg(shape, (y) => top + y * 0.88) : "";
    return svgDoc(
      paint.defs,
      `${backdrop(paint, look.base, seed + 1, 1120)}${softShadow(paint, drawn.floor.cx, Math.min(1180, drawn.floor.y + 40), drawn.floor.rx * 0.9, 34, 0.3)}${hanger}<g transform="translate(60 ${top}) scale(0.88)">${drawn.svg}</g>${vignette(paint)}`,
    );
  }
  return svgDoc(
    paint.defs,
    `${backdrop(paint, look.base, seed)}${softShadow(paint, drawn.floor.cx, drawn.floor.y, drawn.floor.rx, 40, 0.32)}${drawn.svg}`,
  );
}

let grainTile: Buffer | null = null;
async function grain(): Promise<Buffer> {
  if (grainTile) return grainTile;
  const size = 256;
  const raw = Buffer.alloc(size * size * 4);
  let s = 20261205;
  for (let i = 0; i < size * size; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const v = s >>> 24;
    raw[i * 4] = v;
    raw[i * 4 + 1] = v;
    raw[i * 4 + 2] = v;
    raw[i * 4 + 3] = 34;
  }
  grainTile = await sharp(raw, { raw: { width: size, height: size, channels: 4 } })
    .png()
    .toBuffer();
  return grainTile;
}

async function render(svg: string, file: string, quality: number) {
  await sharp(Buffer.from(svg))
    .composite([{ input: await grain(), tile: true, blend: "overlay" }])
    .jpeg({ quality, mozjpeg: true, progressive: true, chromaSubsampling: "4:2:0" })
    .toFile(file);
}

/** One WebP per width (lib/media/renditions.ts), each resized from the JPEG original. */
async function renditions(jpeg: string, base: string) {
  const source = sharp(jpeg);
  await Promise.all(
    RENDITION_WIDTHS.map((width) =>
      source
        .clone()
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: RENDITION_QUALITY, effort: 4 })
        .toFile(path.join(RENDITION_OUT, renditionFile(base, width))),
    ),
  );
}

const digest = (...parts: string[]) =>
  parts
    .reduce((h, part) => h.update(part).update("\0"), createHash("sha256"))
    .digest("hex")
    .slice(0, 16);

type Job = {
  name: string;
  base: string;
  file: string;
  svg: string;
  quality: number;
  key: string | null;
  sizesKey: string | null;
};

async function main() {
  const force = process.argv.includes("--force");
  const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
  const f = loadFixtures();
  mkdirSync(RENDITION_OUT, { recursive: true });
  const manifest: Record<string, string> = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};
  const jobs: Job[] = [];
  const keep = new Set<string>();
  const keepSizes = new Set<string>();
  for (const p of f.products) {
    if (only && !p.sku.startsWith(only)) continue;
    for (const image of expandImages(p)) {
      const base = `${p.sku}-${image.n}`;
      const name = `${base}.jpg`;
      const file = path.join(OUT_DIR, name);
      const sizeFiles = RENDITION_WIDTHS.map((w) => renditionFile(base, w));
      if (image.missing) {
        // Must answer 404 (docs/04 §3), in every size.
        rmSync(file, { force: true });
        for (const s of sizeFiles) rmSync(path.join(RENDITION_OUT, s), { force: true });
        delete manifest[name];
        delete manifest[`r/${name}`];
        continue;
      }
      keep.add(name);
      for (const s of sizeFiles) keepSizes.add(s);
      const svg = pictureSvg(p, image, f.colors);
      // Close-ups are all texture, which JPEG finds expensive: a lower quality keeps them under 300 KB.
      const quality = image.kind === "detail" ? 66 : 80;
      const key = digest(GENERATOR_VERSION, String(quality), svg);
      const sizesKey = digest(key, RENDITION_WIDTHS.join(","), String(RENDITION_QUALITY));
      const picture = force || manifest[name] !== key || !existsSync(file);
      const sizes =
        picture ||
        manifest[`r/${name}`] !== sizesKey ||
        sizeFiles.some((s) => !existsSync(path.join(RENDITION_OUT, s)));
      if (picture || sizes)
        jobs.push({ name, base, file, svg, quality, key: picture ? key : null, sizesKey: sizes ? sizesKey : null });
    }
  }
  const started = Date.now();
  const total = jobs.length;
  let pictures = 0;
  let sized = 0;
  const workers = Array.from({ length: 4 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      if (job.key) {
        await render(job.svg, job.file, job.quality);
        manifest[job.name] = job.key;
        pictures++;
      }
      if (job.sizesKey) {
        await renditions(job.file, job.base);
        manifest[`r/${job.name}`] = job.sizesKey;
        sized++;
      }
    }
  });
  await Promise.all(workers);
  if (!only) {
    // Files nothing points at any more (a picture dropped from the fixtures, a width no longer used).
    for (const name of readdirSync(OUT_DIR))
      if (name.endsWith(".jpg") && !keep.has(name)) rmSync(path.join(OUT_DIR, name));
    for (const name of readdirSync(RENDITION_OUT)) if (!keepSizes.has(name)) rmSync(path.join(RENDITION_OUT, name));
    for (const name of Object.keys(manifest)) if (!keep.has(name.replace(/^r\//, ""))) delete manifest[name];
  }
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 0));
  console.info(
    `media: ${pictures} pictures and ${sized} size sets generated, ${keep.size - total} up to date (${((Date.now() - started) / 1000).toFixed(1)} s)`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
