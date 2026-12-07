import { eq } from "drizzle-orm";
import { z } from "zod";
import { hasLabAccess } from "@/lib/auth/lab-access";
import { clearedSessionCookie, issueSession, sessionCookie } from "@/lib/auth/session";
import { CART_COOKIE, ensureCart } from "@/lib/cart/cart";
import { RETIRABLE_TOPICS, setHelpRetired, setReturnPolicyEdited } from "@/lib/content/overrides";
import { getDb } from "@/lib/db/client";
import { customers } from "@/lib/db/schema";
import { FEED_BREAKS } from "@/lib/feeds/respond";
import { isHttps, isSameOrigin, safeNext, seeOther } from "@/lib/http/request";
import { CART_TARGET_LIMITS, DEFAULT_CART_TARGET, LOGIN_PERSONAS, fillCartTo } from "@/lib/lab/scenarios";
import { LAB_SETTING, writeLabSetting } from "@/lib/lab/settings";

/*
 * POST /api/lab/scenarios — docs/02 §10.10's scenario buttons. The browser ones
 * (cart, login, new visitor) change the tester's own cookies and land on the store
 * page where the widget sees the result; the content and feed ones change the site
 * for everyone and return to the console.
 */

const input = z.discriminatedUnion("scenario", [
  z.object({
    scenario: z.literal("fill-cart"),
    target: z.coerce
      .number()
      .int()
      .min(CART_TARGET_LIMITS.min)
      .max(CART_TARGET_LIMITS.max)
      .default(DEFAULT_CART_TARGET),
  }),
  z.object({ scenario: z.literal("login"), persona: z.enum(LOGIN_PERSONAS).default("batbold") }),
  z.object({ scenario: z.literal("new-visitor") }),
  z.object({ scenario: z.literal("return-policy"), action: z.enum(["edit", "restore"]).default("edit") }),
  z.object({
    scenario: z.literal("retire"),
    topic: z.enum(RETIRABLE_TOPICS).default("belgiin-kart"),
    action: z.enum(["retire", "restore"]).default("retire"),
  }),
  z.object({ scenario: z.literal("feed"), mode: z.enum(["none", ...FEED_BREAKS]).default("html") }),
]);

function fields(data: FormData | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of data ?? []) if (typeof value === "string" && value !== "") out[key] = value.slice(0, 100);
  return out;
}

function back(from: string, done: string) {
  const [path, hash] = from.split("#");
  const url = new URL(path!, "http://x");
  url.searchParams.set("done", done);
  return seeOther(`${url.pathname}${url.search}${hash ? `#${hash}` : ""}`);
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  const data = await request.formData().catch(() => null);
  const raw = fields(data);
  const parsed = input.safeParse(raw);
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  const from = safeNext(raw.from, ["/lab"], "/lab");
  const s = parsed.data;

  switch (s.scenario) {
    case "fill-cart": {
      const plan = await fillCartTo(await ensureCart(), s.target);
      return plan ? seeOther("/cart") : back(from, "cart-empty");
    }
    case "login": {
      const who = await getDb().select().from(customers).where(eq(customers.persona, s.persona)).get();
      if (!who || who.isAdmin) return back(from, "login-missing");
      return seeOther("/account", {
        headers: { "Set-Cookie": sessionCookie(request, await issueSession(who.id, who.passwordHash)) },
      });
    }
    case "new-visitor": {
      const headers = new Headers();
      headers.append("Set-Cookie", clearedSessionCookie(request));
      headers.append(
        "Set-Cookie",
        [`${CART_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0", isHttps(request) ? "Secure" : ""]
          .filter(Boolean)
          .join("; "),
      );
      // The widget keeps its visitor id in the browser's storage; clearing it makes the
      // next page a first visit (R4). Cookies are cleared one by one above, so the lab
      // passcode cookie survives.
      headers.set("Clear-Site-Data", '"storage"');
      return seeOther("/", { headers });
    }
    case "return-policy":
      await setReturnPolicyEdited(s.action === "edit");
      return back(from, `return-${s.action}`);
    case "retire":
      await setHelpRetired(s.topic, s.action === "retire");
      return back(from, `${s.action}-${s.topic}`);
    case "feed":
      await writeLabSetting(LAB_SETTING.feedBreak, s.mode === "none" ? null : s.mode);
      return back(from, s.mode === "none" ? "feed-fixed" : `feed-${s.mode}`);
  }
}
