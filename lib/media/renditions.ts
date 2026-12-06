/*
 * Responsive renditions of the generated product pictures (docs/DECISIONS.md D-019).
 * `pnpm media` writes one WebP per width beside each JPEG; the next/image loader
 * (lib/media/loader.ts) points every srcset entry at one of them, so nothing is resized
 * while a page is being served. The JPEG originals stay where they are for Open Graph,
 * JSON-LD and the feeds, which must name stable, full-size files (docs/03 §1.4).
 */

/** Every width next/image may ask for: next.config.ts takes its device and image sizes from here. */
export const RENDITION_WIDTHS = [160, 320, 480, 640, 960, 1280, 1600] as const;

export const RENDITION_DIR = "/media/products/r";

const SOURCE = /^\/media\/products\/([A-Z0-9-]+-\d+)\.jpg$/;

/** The smallest rendition at least as wide as asked for; the largest when none is. */
export function renditionWidth(requested: number): number {
  return RENDITION_WIDTHS.find((w) => w >= requested) ?? RENDITION_WIDTHS[RENDITION_WIDTHS.length - 1]!;
}

/** `/media/products/TAL-W-SW-003-1.jpg` at 640 → `/media/products/r/TAL-W-SW-003-1-640.webp`; null for other files. */
export function renditionPath(src: string, width: number): string | null {
  const match = SOURCE.exec(src);
  return match ? `${RENDITION_DIR}/${match[1]}-${renditionWidth(width)}.webp` : null;
}

/** File name of one rendition, as the generator writes it. */
export function renditionFile(baseName: string, width: number): string {
  return `${baseName}-${width}.webp`;
}
