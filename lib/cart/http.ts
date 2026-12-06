import "server-only";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, toLocale, type Locale } from "@/lib/i18n/config";
import { isSameOrigin } from "@/lib/http/request";

export async function requestLocale(request: Request): Promise<Locale> {
  const fromQuery = new URL(request.url).searchParams.get("lang");
  if (fromQuery) return toLocale(fromQuery);
  return toLocale((await cookies()).get(LOCALE_COOKIE)?.value);
}

/** Cart writes are same-origin JSON requests (CSRF-safe: a cross-site form cannot send them). */
export function guardWrite(request: Request): Response | null {
  if (!isSameOrigin(request)) return Response.json({ error: "forbidden" }, { status: 403 });
  if (!(request.headers.get("content-type") ?? "").includes("application/json") && request.method !== "DELETE") {
    return Response.json({ error: "json_required" }, { status: 415 });
  }
  return null;
}

export const noStore = { "cache-control": "no-store" };
