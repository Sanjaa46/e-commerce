import { z } from "zod";
import { POST as receive } from "@/app/api/voicollo/webhook/route";
import { hasLabAccess } from "@/lib/auth/lab-access";
import { isSameOrigin, seeOther } from "@/lib/http/request";
import { LAB_SETTING, writeLabSetting } from "@/lib/lab/settings";
import { absoluteUrl } from "@/lib/site";
import { sampleEnvelope, SAMPLE_TYPES } from "@/lib/voicollo/samples";
import { signWebhook, WEBHOOK_INJECTIONS, webhookSecret } from "@/lib/voicollo/webhooks";

const input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("secret"),
    secret: z
      .string()
      .trim()
      .max(300)
      .refine((v) => v === "" || (v.length >= 16 && /^\S+$/.test(v)), "secret"),
    clear: z.boolean(),
  }),
  z.object({ action: z.literal("inject"), mode: z.enum(["", ...WEBHOOK_INJECTIONS]) }),
  z.object({ action: z.literal("test"), type: z.enum(SAMPLE_TYPES), wrong: z.boolean() }),
]);

/** POST /api/lab/webhooks — the webhook secret, failure injection, and a signed test event (lab only). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  const data = await request.formData().catch(() => null);
  const parsed = input.safeParse({
    action: data?.get("action"),
    secret: String(data?.get("secret") ?? ""),
    clear: data?.get("clear") === "1",
    mode: data?.get("mode") ?? "",
    type: data?.get("type") ?? "",
    wrong: data?.get("wrong") === "1",
  });
  if (!parsed.success)
    return seeOther(`/lab/webhooks?error=${encodeURIComponent(parsed.error.issues[0]?.message ?? "invalid")}`);
  const body = parsed.data;
  if (body.action === "secret") {
    if (body.clear) await writeLabSetting(LAB_SETTING.voicolloWebhookSecret, null);
    else if (body.secret) await writeLabSetting(LAB_SETTING.voicolloWebhookSecret, body.secret);
    return seeOther("/lab/webhooks?saved=secret");
  }
  if (body.action === "inject") {
    await writeLabSetting(LAB_SETTING.webhookInject, body.mode || null);
    return seeOther("/lab/webhooks?saved=inject");
  }
  // A test event through the real receiver, signed as Voicollo would (or wrongly on purpose).
  const secret = (await webhookSecret()).value;
  if (!secret) return seeOther("/lab/webhooks?tested=no_secret#events");
  const raw = JSON.stringify(sampleEnvelope(body.type));
  const signature = signWebhook(raw, body.wrong ? `wrong-${secret}` : secret, Math.floor(Date.now() / 1000));
  const answer = await receive(
    new Request(absoluteUrl("/api/voicollo/webhook"), {
      method: "POST",
      headers: { "content-type": "application/json", "x-voicollo-signature": signature },
      body: raw,
    }),
  );
  return seeOther(`/lab/webhooks?tested=${answer.status}#events`);
}
