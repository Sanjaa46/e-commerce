import { after } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { voicolloEvents } from "@/lib/db/schema";
import { cappedText } from "@/lib/http/form";
import {
  INJECTED_WAIT_MS,
  processEvent,
  seenBefore,
  verifySignature,
  webhookInjection,
  webhookSecret,
} from "@/lib/voicollo/webhooks";

const envelope = z.object({
  id: z.string().min(1).max(200),
  type: z.string().min(1).max(100),
  created_at: z.string().max(100),
  tenant_id: z.string().max(200).optional(),
  data: z.record(z.string(), z.unknown()),
});

const MAX_BODY = 1024 * 1024;

/** After the answer (Next's `after`); outside a request (tests), on the next tick. */
function later(task: () => Promise<void>) {
  try {
    after(task);
  } catch {
    setTimeout(() => void task(), 0);
  }
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * POST /api/voicollo/webhook — every Voicollo event (docs/03 §5). The signature is
 * checked first (401 with the reason when it fails); the event is stored, answered
 * at once, and processed after; a repeated id is acknowledged and ignored. /lab can
 * make it answer 500, or wait 12 s, to watch Voicollo's retries.
 */
export async function POST(request: Request) {
  const raw = await cappedText(request, MAX_BODY);
  if (raw === "too_large") return Response.json({ error: "Body too large" }, { status: 413 });
  const secret = await webhookSecret();
  const verdict = verifySignature(request.headers.get("x-voicollo-signature"), raw, secret.value);
  const parsed = (() => {
    try {
      return envelope.safeParse(JSON.parse(raw));
    } catch {
      return null;
    }
  })();
  const event = parsed?.success ? parsed.data : null;
  const base = {
    eventId: event?.id ?? null,
    type: event?.type ?? null,
    tenantId: event?.tenant_id ?? null,
    eventCreatedAt: event?.created_at ?? null,
    receivedAt: new Date(),
    signature: verdict.result,
    signatureReason: verdict.reason,
    skewSeconds: verdict.skew,
    payload: raw.slice(0, 64 * 1024),
  };
  const db = getDb();

  if (verdict.result !== "valid") {
    await db.insert(voicolloEvents).values({ ...base, responseStatus: 401 });
    return Response.json({ error: "Invalid signature", reason: verdict.result }, { status: 401 });
  }
  if (!event) {
    await db.insert(voicolloEvents).values({ ...base, responseStatus: 400, processError: "not an event envelope" });
    return Response.json({ error: "Not an event envelope" }, { status: 400 });
  }
  const injection = await webhookInjection();
  if (injection === "500") {
    await db.insert(voicolloEvents).values({ ...base, responseStatus: 500, injected: "500" });
    return Response.json({ error: "Injected failure (/lab)" }, { status: 500 });
  }
  const duplicate = await seenBefore(event.id);
  const [row] = await db
    .insert(voicolloEvents)
    .values({ ...base, responseStatus: 200, duplicate, injected: injection })
    .returning({ seq: voicolloEvents.seq });
  if (!duplicate && row) later(() => processEvent(row.seq));
  if (injection === "timeout") await wait(INJECTED_WAIT_MS, request.signal);
  return Response.json({ ok: true, duplicate });
}
