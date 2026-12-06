import { clearedSessionCookie } from "@/lib/auth/session";
import { isSameOrigin, seeOther } from "@/lib/http/request";

/** POST /api/auth/logout — a full page load follows, so the widget boots without an identity. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  return seeOther("/", { headers: { "Set-Cookie": clearedSessionCookie(request) } });
}
