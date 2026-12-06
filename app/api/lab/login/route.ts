import { z } from "zod";
import { passcodeMatches } from "@/lib/auth/lab-access";
import { issueLabToken, LAB_COOKIE, LAB_COOKIE_MAX_AGE } from "@/lib/auth/lab-token";
import { isHttps, isSameOrigin, safeNext, seeOther } from "@/lib/http/request";

const form = z.object({ passcode: z.string().min(1).max(200), next: z.string().max(500).optional() });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const data = await request.formData().catch(() => null);
  const parsed = form.safeParse({ passcode: data?.get("passcode"), next: data?.get("next") ?? undefined });
  const next = safeNext(parsed.data?.next, ["/lab", "/admin"], "/lab");
  if (!parsed.success || !passcodeMatches(parsed.data.passcode)) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    return seeOther(`/lab/login?error=1&next=${encodeURIComponent(next)}`);
  }
  const response = seeOther(next);
  const cookie = [
    `${LAB_COOKIE}=${await issueLabToken()}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${LAB_COOKIE_MAX_AGE}`,
    isHttps(request) ? "Secure" : "",
  ].filter(Boolean);
  response.headers.append("Set-Cookie", cookie.join("; "));
  return response;
}
