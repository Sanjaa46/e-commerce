import fontkit from "@pdf-lib/fontkit";

/*
 * Text for the generated pictures, drawn as outlines from the vendored fonts
 * (assets/fonts): the build machine's installed fonts never matter, and a rebuild
 * gives the same picture. A character the main face lacks (₮ in Onest) comes from
 * the fallback face.
 */

type FontkitFont = ReturnType<typeof fontkit.create>;
type Glyph = {
  advanceWidth: number;
  path: {
    scale(x: number, y?: number): Glyph["path"];
    translate(x: number, y: number): Glyph["path"];
    toSVG(): string;
  };
};

export type Face = { main: FontkitFont; fallback: FontkitFont };

export function loadFace(main: Uint8Array, fallback: Uint8Array): Face {
  return { main: fontkit.create(main as Buffer), fallback: fontkit.create(fallback as Buffer) };
}

function glyphs(face: Face, text: string) {
  const out: { font: FontkitFont; glyph: Glyph }[] = [];
  for (const char of [...text]) {
    const cp = char.codePointAt(0)!;
    const font = face.main.hasGlyphForCodePoint(cp) ? face.main : face.fallback;
    out.push({ font, glyph: font.glyphForCodePoint(cp) as unknown as Glyph });
  }
  return out;
}

export function textWidth(face: Face, text: string, size: number, tracking = 0): number {
  return (
    glyphs(face, text).reduce((w, g) => w + (g.glyph.advanceWidth / g.font.unitsPerEm) * size + tracking, 0) -
    (text ? tracking : 0)
  );
}

/** An SVG <path> for one line of text; `x` is the start, middle or end by `anchor`; `y` the baseline. */
export function textPath(
  face: Face,
  text: string,
  x: number,
  y: number,
  size: number,
  options: { anchor?: "start" | "middle" | "end"; fill?: string; tracking?: number } = {},
): string {
  const tracking = options.tracking ?? 0;
  const total = textWidth(face, text, size, tracking);
  let at = options.anchor === "middle" ? x - total / 2 : options.anchor === "end" ? x - total : x;
  const parts: string[] = [];
  for (const { font, glyph } of glyphs(face, text)) {
    const scale = size / font.unitsPerEm;
    const d = glyph.path.scale(scale, -scale).translate(at, y).toSVG();
    if (d) parts.push(d);
    at += glyph.advanceWidth * scale + tracking;
  }
  return `<path d="${parts.join(" ")}" fill="${options.fill ?? "currentColor"}"/>`;
}
