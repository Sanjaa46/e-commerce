/*
 * Drawing kit for the generated product pictures (docs/DECISIONS.md D-007).
 * Everything is drawn in a 1000 × 1250 viewBox (4:5) and rendered at 1600 × 2000.
 * No text: the build container may have no fonts, and pictures stay language-free.
 */

export type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: Rgb): string {
  return `#${[r, g, b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** Mix towards white (amount > 0) or black (amount < 0). */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const target = amount >= 0 ? 255 : 0;
  const t = Math.abs(amount);
  return rgbToHex([r + (target - r) * t, g + (target - g) * t, b + (target - b) * t]);
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// ───────────────────────── Textures (SVG <pattern>s) ─────────────────────────

export type Texture = "knit" | "cable" | "twill" | "felt" | "weave" | "fine";

/** Stockinette: columns of V-shaped stitches, each V two leaning loops over a shadowed ground. */
function knitPattern(id: string, base: string, cell: number): string {
  const w = cell;
  const h = cell * 0.9;
  const ground = shade(base, -0.3);
  const light = shade(base, 0.22);
  const rx = w * 0.235;
  const ry = h * 0.56;
  const loop = (cx: number, angle: number) =>
    `<ellipse cx="${cx}" cy="${h * 0.5}" rx="${rx}" ry="${ry}" transform="rotate(${angle} ${cx} ${h * 0.5})" fill="${base}"/>` +
    `<ellipse cx="${cx + (angle < 0 ? -w * 0.03 : w * 0.03)}" cy="${h * 0.34}" rx="${rx * 0.45}" ry="${ry * 0.42}" transform="rotate(${angle} ${cx} ${h * 0.5})" fill="${light}" opacity=".55"/>`;
  return `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">
  <rect width="${w}" height="${h}" fill="${ground}"/>
  ${loop(w * 0.285, -22)}${loop(w * 0.715, 22)}
</pattern>`;
}

function twillPattern(id: string, base: string): string {
  const dark = shade(base, -0.22);
  const light = shade(base, 0.1);
  return `<pattern id="${id}" width="9" height="9" patternUnits="userSpaceOnUse">
  <rect width="9" height="9" fill="${base}"/>
  <path d="M-1 10 L10 -1" stroke="${dark}" stroke-width="2.2" opacity=".35"/>
  <path d="M-1 5 L5 -1 M4 10 L10 4" stroke="${light}" stroke-width="1" opacity=".35"/>
</pattern>`;
}

function weavePattern(id: string, base: string): string {
  const dark = shade(base, -0.2);
  const light = shade(base, 0.12);
  return `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse">
  <rect width="16" height="16" fill="${base}"/>
  <path d="M0 4 H8 M8 12 H16" stroke="${light}" stroke-width="3" opacity=".5"/>
  <path d="M4 8 V16 M12 0 V8" stroke="${dark}" stroke-width="3" opacity=".35"/>
</pattern>`;
}

function feltPattern(id: string, base: string, seed: number): string {
  const spots: string[] = [];
  let s = seed;
  const next = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 14; i++) {
    const x = next() * 60;
    const y = next() * 60;
    const r = 0.5 + next() * 1.4;
    const tone = next() > 0.5 ? shade(base, 0.2) : shade(base, -0.22);
    spots.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="${tone}" opacity=".55"/>`);
  }
  return `<pattern id="${id}" width="60" height="60" patternUnits="userSpaceOnUse">
  <rect width="60" height="60" fill="${base}"/>${spots.join("")}
</pattern>`;
}

function ribPattern(id: string, base: string, size = 12): string {
  return `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">
  <rect width="${size}" height="${size}" fill="${shade(base, -0.1)}"/>
  <rect x="${size * 0.1}" width="${size * 0.42}" height="${size}" fill="${shade(base, 0.12)}" opacity=".8"/>
</pattern>`;
}

/** A pattern id per texture; `defs` collects the markup. */
export class Paint {
  defs: string[] = [];
  private n = 0;

  constructor(private readonly seed: number) {}

  private id(prefix: string) {
    return `${prefix}${this.n++}`;
  }

  texture(kind: Texture, base: string, gauge = 12, scale = 1): string {
    const id = this.id("t");
    const cell = Math.max(9, Math.min(40, 150 / Math.max(3, gauge))) * scale;
    switch (kind) {
      case "knit":
      case "cable":
        this.defs.push(knitPattern(id, base, cell));
        break;
      case "fine":
        this.defs.push(knitPattern(id, base, 9 * scale));
        break;
      case "twill":
        this.defs.push(
          twillPattern(id, base).replace(
            'width="9" height="9" patternUnits',
            `width="9" height="9" patternTransform="scale(${scale})" patternUnits`,
          ),
        );
        break;
      case "weave":
        this.defs.push(
          weavePattern(id, base).replace(
            'patternUnits="userSpaceOnUse"',
            `patternUnits="userSpaceOnUse" patternTransform="scale(${scale})"`,
          ),
        );
        break;
      case "felt":
        this.defs.push(
          feltPattern(id, base, this.seed + this.n).replace(
            'patternUnits="userSpaceOnUse"',
            `patternUnits="userSpaceOnUse" patternTransform="scale(${scale})"`,
          ),
        );
        break;
    }
    return `url(#${id})`;
  }

  rib(base: string, size = 12): string {
    const id = this.id("r");
    this.defs.push(ribPattern(id, base, size));
    return `url(#${id})`;
  }

  linear(stops: [number, string, number][], vertical = false): string {
    const id = this.id("g");
    this.defs.push(
      `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">${stops
        .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`)
        .join("")}</linearGradient>`,
    );
    return `url(#${id})`;
  }

  radial(stops: [number, string, number][]): string {
    const id = this.id("rg");
    this.defs.push(
      `<radialGradient id="${id}" cx="50%" cy="50%" r="50%">${stops
        .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`)
        .join("")}</radialGradient>`,
    );
    return `url(#${id})`;
  }

  clip(d: string): string {
    const id = this.id("c");
    this.defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`);
    return `url(#${id})`;
  }
}

// ───────────────────────── Volume and finishing ─────────────────────────

/** Side shadows and a lighter shoulder line, so a flat silhouette reads as cloth. */
export function volume(p: Paint, d: string): string {
  const sides = p.linear([
    [0, "#000", 0.24],
    [0.2, "#000", 0],
    [0.8, "#000", 0],
    [1, "#000", 0.24],
  ]);
  const top = p.linear(
    [
      [0, "#fff", 0.14],
      [0.45, "#fff", 0],
      [1, "#000", 0.16],
    ],
    true,
  );
  return `<path d="${d}" fill="${sides}"/><path d="${d}" fill="${top}"/>`;
}

export function softShadow(p: Paint, cx: number, cy: number, rx: number, ry: number, strength = 0.3): string {
  const g = p.radial([
    [0, "#000", strength],
    [1, "#000", 0],
  ]);
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${g}"/>`;
}

export function fold(d: string, color: string, width = 7, opacity = 0.14): string {
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" opacity="${opacity}"/>`;
}

/** The ТАЛ saddle stitch, as on the site (docs/02 §2). */
export function stitchLine(d: string, color: string, width = 3): string {
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-dasharray="${width * 4} ${width * 3}"/>`;
}

// ───────────────────────── Backdrops ─────────────────────────

const LIGHT_BACKDROPS: [string, string][] = [
  ["#EEE5D7", "#DCCFBB"],
  ["#E8E0D3", "#D3C7B5"],
  ["#E4DFD7", "#CCC4B7"],
  ["#EDE2CF", "#D8C6A9"],
];
const DEEP_BACKDROPS: [string, string][] = [
  ["#CDBEA6", "#B09D82"],
  ["#C7BBA9", "#A99B86"],
  ["#BFB2A0", "#9E907D"],
];

/** A wall and a floor whose meeting line is a quiet horizon. */
export function backdrop(p: Paint, subject: string, pick: number, horizon = 1040): string {
  const set = luminance(subject) > 0.45 ? DEEP_BACKDROPS : LIGHT_BACKDROPS;
  const [top, bottom] = set[pick % set.length]!;
  const wall = p.linear(
    [
      [0, top, 1],
      [1, bottom, 1],
    ],
    true,
  );
  const floor = p.linear(
    [
      [0, shade(bottom, -0.06), 1],
      [1, shade(bottom, -0.14), 1],
    ],
    true,
  );
  return `<rect width="1000" height="1250" fill="${wall}"/><rect y="${horizon}" width="1000" height="${1250 - horizon}" fill="${floor}"/><path d="M0 ${horizon} H1000" stroke="${shade(bottom, -0.25)}" stroke-width="1.5" opacity=".5"/>`;
}

export function vignette(p: Paint): string {
  const g = p.radial([
    [0.55, "#000", 0],
    [1, "#000", 0.22],
  ]);
  return `<rect width="1000" height="1250" fill="${g}"/>`;
}
