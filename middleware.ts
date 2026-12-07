import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { LAB_COOKIE, verifyLabToken } from "@/lib/auth/lab-token";
import { goneHtml, isRetiredPath } from "@/lib/content/gone";
import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALE_QUERY, isLocale } from "@/lib/i18n/config";
import { isCrawler, logCrawl, middlewareStatus } from "@/lib/lab/crawl";
import { isPageView, recordVisit, utmFrom } from "@/lib/lab/visits";

const YEAR = 60 * 60 * 24 * 365;

function isConsolePath(pathname: string) {
  return /^\/(lab|admin)(\/|$)/.test(pathname);
}

function languageFromQuery(request: NextRequest) {
  const value = request.nextUrl.searchParams.get(LOCALE_QUERY);
  return isLocale(value) ? value : null;
}

function rememberLanguage(response: NextResponse, request: NextRequest) {
  const fromQuery = languageFromQuery(request);
  if (fromQuery && fromQuery !== request.cookies.get(LOCALE_COOKIE)?.value) {
    response.cookies.set(LOCALE_COOKIE, fromQuery, { path: "/", maxAge: YEAR, sameSite: "lax" });
  }
  return response;
}

export async function middleware(request: NextRequest, event: NextFetchEvent) {
  const response = await route(request, event);
  // Voicollo's crawler is logged like every other request from Voicollo (docs/03 §0, §6.1).
  if (isCrawler(request.headers.get("user-agent"))) {
    event.waitUntil(logCrawl(request, middlewareStatus(response)).catch(() => {}));
  }
  return response;
}

async function route(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl;

  // /lab and /admin: passcode gate, no locale rewrite, never a widget.
  if (isConsolePath(pathname)) {
    if (pathname === "/lab/login") return rememberLanguage(NextResponse.next(), request);
    if (!(await verifyLabToken(request.cookies.get(LAB_COOKIE)?.value))) {
      const login = request.nextUrl.clone();
      login.pathname = "/lab/login";
      login.search = `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`;
      return NextResponse.redirect(login);
    }
    return rememberLanguage(NextResponse.next(), request);
  }

  // Already rewritten (or a stray /mn/… link): never rewrite twice. With a wrong
  // HOSTNAME, Next's standalone server proxies rewrites back to itself, and a
  // second rewrite would loop forever.
  if (/^\/(mn|en)(\/|$)/.test(pathname)) return NextResponse.next();

  // Storefront: the language is `?lang=` → cookie → Mongolian. Paths never change;
  // the locale is an internal segment so `/product/*` rules match both languages.
  const fromQuery = languageFromQuery(request);
  const fromCookie = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = fromQuery ?? (isLocale(fromCookie) ? fromCookie : DEFAULT_LOCALE);

  if (request.method === "GET" || request.method === "HEAD") {
    // A help page retired from /lab is gone for people and crawlers alike (docs/03 §6.1).
    if (await isRetiredPath(pathname)) {
      const gone = new NextResponse(request.method === "GET" ? goneHtml(locale) : null, {
        status: 410,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "Content-Language": locale,
        },
      });
      return rememberLanguage(gone, request);
    }
    // Campaign links (the chat's «Үзэх» adds utm_source=chatbridge) are counted for /lab/analytics.
    const utm = request.method === "GET" ? utmFrom(request.nextUrl.searchParams) : null;
    if (utm && isPageView(request.headers)) event.waitUntil(recordVisit(pathname, utm).catch(() => {}));
  }

  const target = request.nextUrl.clone();
  target.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  const response = NextResponse.rewrite(target);
  response.headers.set("Content-Language", locale);
  return rememberLanguage(response, request);
}

export const config = {
  // Node.js, not Edge: retired pages and visits are looked up in SQLite (libSQL needs Node).
  runtime: "nodejs",
  matcher: [
    "/((?!api/|feeds/|wp-json/|_next/|media/|voicollo-stub/|favicon\\.ico|icon\\.|apple-icon\\.|robots\\.txt|sitemap\\.xml|.*\\.[A-Za-z0-9]{2,5}$).*)",
  ],
};
