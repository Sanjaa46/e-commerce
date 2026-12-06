import { type Locale } from "./config";

/**
 * Internal links carry `?lang=en` in English so a crawler without cookies stays in
 * English (docs/01 §6); Mongolian links stay plain. Absolute and hash links pass.
 */
export function localeHref(href: string, locale: Locale): string {
  if (locale !== "en" || !href.startsWith("/") || href.startsWith("//")) return href;
  const hashIndex = href.indexOf("#");
  const base = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : "";
  if (/[?&]lang=/.test(base)) return href;
  return `${base}${base.includes("?") ? "&" : "?"}lang=en${hash}`;
}

/** Same path in the other language (used by the language switch). */
export function switchLocaleHref(pathname: string, search: string, target: Locale): string {
  const params = new URLSearchParams(search);
  params.set("lang", target);
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ""}`;
}
