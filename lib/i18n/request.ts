import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { LOCALE_COOKIE, TIME_ZONE, isLocale, toLocale } from "./config";

/*
 * Storefront pages live under the internal `[locale]` segment (the middleware rewrites
 * `/product/x` to `/mn/product/x` or `/en/product/x`), so the locale arrives as the
 * segment. /lab and /admin have no segment: they read the language cookie instead.
 */
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  let locale = isLocale(requested) ? requested : undefined;
  if (!locale) {
    const jar = await cookies();
    locale = toLocale(jar.get(LOCALE_COOKIE)?.value);
  }
  const messages = (await import(`../../messages/${locale}.json`)).default;
  return { locale, messages, timeZone: TIME_ZONE };
});
