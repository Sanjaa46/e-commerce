import { Cormorant_Garamond, IBM_Plex_Mono, Onest } from "next/font/google";
import localFont from "next/font/local";
import type { CSSProperties } from "react";

/*
 * docs/02 §4: every face loads latin, cyrillic AND cyrillic-ext — Mongolian Ө ө Ү ү
 * live only in cyrillic-ext. next/font self-hosts every subset Google serves; the
 * `subsets` list only decides what is preloaded.
 */

export const fontDisplay = Cormorant_Garamond({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["300", "400", "500", "600"],
  style: ["normal"],
  display: "swap",
  variable: "--font-display-raw",
});

export const fontDisplayItalic = Cormorant_Garamond({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["300", "400", "500"],
  style: ["italic"],
  display: "swap",
  preload: false,
  variable: "--font-display-italic-raw",
});

export const fontUi = Onest({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["400", "500", "600"],
  display: "swap",
  // Only the display face is preloaded (it draws the hero headline); body text swaps
  // in from a metric-matched fallback, so nothing shifts (docs/DECISIONS.md).
  preload: false,
  variable: "--font-ui-raw",
});

export const fontMono = IBM_Plex_Mono({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["400", "500"],
  display: "swap",
  preload: false,
  variable: "--font-mono-raw",
});

/* Onest has no ₮ (U+20AE) in any subset; this one-glyph Manrope subset fills it. */
export const fontTugrik = localFont({
  src: "../app/fonts/tal-tugrik.woff2",
  weight: "200 800",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+20AE" }],
  variable: "--font-tugrik-raw",
});

/** Put `insert` right after the primary face, before next/font's metric fallback. */
function stack(primary: string, insert?: string): string {
  const parts = primary.split(",").map((part) => part.trim());
  const [first, ...rest] = parts;
  return [first, insert, ...rest].filter(Boolean).join(", ");
}

export const fontClassNames = [
  fontDisplay.variable,
  fontDisplayItalic.variable,
  fontUi.variable,
  fontMono.variable,
  fontTugrik.variable,
].join(" ");

export const fontStackStyle = {
  "--font-display-stack": stack(fontDisplay.style.fontFamily, fontTugrik.style.fontFamily),
  "--font-display-italic-stack": stack(fontDisplayItalic.style.fontFamily, fontTugrik.style.fontFamily),
  "--font-ui-stack": stack(fontUi.style.fontFamily, fontTugrik.style.fontFamily),
  "--font-mono-stack": stack(fontMono.style.fontFamily, fontTugrik.style.fontFamily),
} as CSSProperties;
