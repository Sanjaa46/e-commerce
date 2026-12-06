import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";

/*
 * Canonical and language alternates for a path: Mongolian at the plain path,
 * English at ?lang=en (docs/01 §6). Pages Voicollo should not crawl use
 * <meta name="googlebot" content="noindex">, never name="robots" (docs/03 §6.1).
 */
export function pageAlternates(path: string, locale: Locale): Metadata["alternates"] {
  return {
    canonical: localeHref(path, locale),
    languages: { mn: path, en: localeHref(path, "en"), "x-default": path },
  };
}

export const NOINDEX: Metadata["other"] = { googlebot: "noindex" };
