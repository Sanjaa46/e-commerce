import { z } from "zod";
import { hasLabAccess } from "@/lib/auth/lab-access";
import { isSameOrigin, safeNext, seeOther } from "@/lib/http/request";
import { markFailed, markPaid } from "@/lib/payments/mock";

const labInput = z.object({
  action: z.enum(["paid", "failed"]),
  next: z.string().max(300).optional(),
});

/**
 * POST /api/lab/payments/[id] — «Төлсөн болгох» / «Амжилтгүй болгох»: the shop's side
 * of a QPay payment, a bank transfer or a card the bank is holding (lab only).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return new Response("Not found", { status: 404 });
  const data = await request.formData().catch(() => null);
  const parsed = labInput.safeParse({ action: data?.get("action"), next: data?.get("next") ?? undefined });
  if (!parsed.success) return new Response("Bad request", { status: 400 });

  const done = parsed.data.action === "paid" ? await markPaid(id) : await markFailed(id, "lab");
  const next = safeNext(parsed.data.next, ["/lab/payments", "/checkout/result", "/checkout/pay"], "/lab/payments");
  if (!next.startsWith("/lab/payments")) return seeOther(next);
  return seeOther(
    `/lab/payments?${new URLSearchParams({ done: done ? parsed.data.action : "stale", id: String(id) })}`,
  );
}
