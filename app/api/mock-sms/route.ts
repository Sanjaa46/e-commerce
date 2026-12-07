import { z } from "zod";
import { logged } from "@/lib/lab/inbound";
import { secretMatches, siteSecret } from "@/lib/lab/site-secrets";
import { queueSms } from "@/lib/mail/outbox";

const input = z.object({
  to: z
    .string()
    .trim()
    .regex(/^\+?[\d\s-]{6,20}$/),
  text: z.string().min(1).max(1600),
});

/**
 * GET /api/mock-sms?to={to}&text={text} with `X-SMS-Key` — the SMS gateway Voicollo is
 * given (docs/03 §8). Nothing is sent: texts land in /lab/outbox with the number,
 * the text and the order they mention.
 */
export async function GET(request: Request) {
  return logged("sms", request, async (meta) => {
    const key = (await siteSecret("smsKey")).value;
    const given = request.headers.get("x-sms-key");
    meta.auth = !key ? "unconfigured" : !given ? "missing" : secretMatches(given, key) ? "ok" : "wrong";
    if (meta.auth !== "ok")
      return Response.json({ ok: false, error: "X-SMS-Key is missing or wrong" }, { status: 401 });
    const url = new URL(request.url);
    const parsed = input.safeParse({ to: url.searchParams.get("to") ?? "", text: url.searchParams.get("text") ?? "" });
    if (!parsed.success) return Response.json({ ok: false, error: "to and text are required" }, { status: 400 });
    const orderRef = /\b(?:CB|TAL)-\d{4,8}\b/.exec(parsed.data.text)?.[0] ?? null;
    await queueSms({
      to: parsed.data.to.replace(/[\s-]/g, ""),
      text: parsed.data.text,
      orderRef: orderRef ?? undefined,
      source: "voicollo_gateway",
    });
    meta.note = orderRef ?? undefined;
    return Response.json({ ok: true });
  });
}
