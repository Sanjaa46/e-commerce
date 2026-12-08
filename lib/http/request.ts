/*
 * Small helpers for route handlers: CSRF-safe same-origin checks for POSTs,
 * relative 303 redirects (correct behind a proxy), and safe "next" targets.
 */

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    const site = request.headers.get("sec-fetch-site");
    return site === "same-origin" || site === "none";
  }
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function seeOther(location: string, init?: { headers?: HeadersInit }): Response {
  const headers = new Headers(init?.headers);
  headers.set("Location", location);
  return new Response(null, { status: 303, headers });
}

/** Only same-site paths under the given prefixes; anything else falls back. */
export function safeNext(value: unknown, prefixes: string[], fallback: string): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\"))
    return fallback;
  return prefixes.some((p) => value === p || value.startsWith(`${p}/`) || value.startsWith(`${p}?`)) ? value : fallback;
}

export function isHttps(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]!.trim() === "https";
  return new URL(request.url).protocol === "https:";
}

/** The origin the browser used, as far as the headers tell (for /lab's address check). */
export function openedAt(headers: Headers): string | null {
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!host || !/^[a-zA-Z0-9.\-:\[\]]{1,260}$/.test(host)) return null;
  const proto = headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" ? "https" : "http";
  return `${proto}://${host}`;
}
