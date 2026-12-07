import { hasLabAccess } from "@/lib/auth/lab-access";
import { isSameOrigin, seeOther } from "@/lib/http/request";
import { stashReveal } from "@/lib/lab/reveal";
import { rotateSiteSecret } from "@/lib/lab/site-secrets";

/** POST /api/lab/tools — a new TOOLS_TOKEN, shown once (docs/03 §4: "rotated from /lab"). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  const reveal = stashReveal(await rotateSiteSecret("toolsToken"));
  return seeOther(`/lab/tool-calls?reveal=${reveal}#token`);
}
