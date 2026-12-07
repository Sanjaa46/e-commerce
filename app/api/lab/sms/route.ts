import { hasLabAccess } from "@/lib/auth/lab-access";
import { isSameOrigin, seeOther } from "@/lib/http/request";
import { stashReveal } from "@/lib/lab/reveal";
import { rotateSiteSecret } from "@/lib/lab/site-secrets";

/** POST /api/lab/sms — a new SMS_KEY for the mock SMS gateway, shown once (docs/03 §8). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  const reveal = stashReveal(await rotateSiteSecret("smsKey"));
  return seeOther(`/lab/outbox?reveal=${reveal}#gateway`);
}
