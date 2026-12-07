import { z } from "zod";
import { hasLabAccess } from "@/lib/auth/lab-access";
import { isSameOrigin, seeOther } from "@/lib/http/request";
import { usableTarget } from "@/lib/lab/outbound";
import { stashReveal } from "@/lib/lab/reveal";
import { LAB_SETTING, writeLabSetting } from "@/lib/lab/settings";
import { rotateSiteSecret } from "@/lib/lab/site-secrets";
import { sendProductWebhook, WOO_TOPICS } from "@/lib/woo/webhooks";

const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("rotate_keys") }),
  z.object({
    action: z.literal("webhook"),
    url: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === "" || usableTarget(v), "url"),
    secret: z
      .string()
      .trim()
      .max(300)
      .refine((v) => v === "" || (v.length >= 8 && /^\S+$/.test(v)), "secret"),
    clear_secret: z.boolean(),
  }),
  z.object({
    action: z.literal("send"),
    product_id: z.coerce.number().int().positive(),
    topic: z.enum(WOO_TOPICS),
    wrong_secret: z.boolean(),
  }),
]);

/** POST /api/lab/woo — WooCommerce mock keys (shown once), the webhook target, and a test send. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  const data = await request.formData().catch(() => null);
  const parsed = input.safeParse({
    action: data?.get("action"),
    url: String(data?.get("url") ?? ""),
    secret: String(data?.get("secret") ?? ""),
    clear_secret: data?.get("clear_secret") === "1",
    product_id: data?.get("product_id") ?? "",
    topic: data?.get("topic") ?? "",
    wrong_secret: data?.get("wrong_secret") === "1",
  });
  if (!parsed.success) {
    return seeOther(`/lab/woo?error=${encodeURIComponent(parsed.error.issues[0]?.message ?? "invalid")}`);
  }
  const body = parsed.data;
  if (body.action === "rotate_keys") {
    const [key, secret] = [await rotateSiteSecret("wooKey"), await rotateSiteSecret("wooSecret")];
    return seeOther(`/lab/woo?reveal=${stashReveal(JSON.stringify({ key, secret }))}#keys`);
  }
  if (body.action === "webhook") {
    await writeLabSetting(LAB_SETTING.wooWebhookUrl, body.url || null);
    if (body.clear_secret) await writeLabSetting(LAB_SETTING.wooWebhookSecret, null);
    else if (body.secret) await writeLabSetting(LAB_SETTING.wooWebhookSecret, body.secret);
    return seeOther("/lab/woo?saved=webhook#webhooks");
  }
  const result = await sendProductWebhook(body.topic, body.product_id, {
    wrongSecret: body.wrong_secret,
    cause: body.wrong_secret ? "lab, wrong secret" : "lab",
  });
  const outcome = result.sent ? "sent" : (result.error ?? "failed");
  return seeOther(`/lab/woo?sent=${encodeURIComponent(outcome)}#deliveries`);
}
