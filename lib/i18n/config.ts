export const LOCALES = ["mn", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "mn";
/** Cookie that remembers the visitor's language. Paths never change with the language. */
export const LOCALE_COOKIE = "tal_lang";
export const LOCALE_QUERY = "lang";
export const TIME_ZONE = "Asia/Ulaanbaatar";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export function toLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}
