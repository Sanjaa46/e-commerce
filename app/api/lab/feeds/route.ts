import { z } from "zod";
import { hasLabAccess } from "@/lib/auth/lab-access";
import { FEED_BREAKS } from "@/lib/feeds/respond";
import { isSameOrigin, seeOther } from "@/lib/http/request";
import { stashReveal } from "@/lib/lab/reveal";
import { LAB_SETTING, writeLabSetting } from "@/lib/lab/settings";
import { rotateSiteSecret } from "@/lib/lab/site-secrets";

const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("rotate") }),
  z.object({ action: z.literal("break"), mode: z.enum(["", ...FEED_BREAKS]) }),
]);

/** POST /api/lab/feeds — a new private-feed token (shown once), or break /feeds/products.json on purpose. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  const data = await request.formData().catch(() => null);
  const parsed = input.safeParse({ action: data?.get("action"), mode: data?.get("mode") ?? "" });
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  if (parsed.data.action === "rotate") {
    const reveal = stashReveal(await rotateSiteSecret("feedToken"));
    return seeOther(`/lab/feeds?reveal=${reveal}#private`);
  }
  await writeLabSetting(LAB_SETTING.feedBreak, parsed.data.mode || null);
  return seeOther("/lab/feeds?saved=break");
}
