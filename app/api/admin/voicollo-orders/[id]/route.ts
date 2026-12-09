import { z } from "zod";
import { adminGuard } from "@/lib/admin/guard";
import { seeOther } from "@/lib/http/request";
import { patchOrderStatus, VOICOLLO_ORDER_STATUSES } from "@/lib/voicollo/public-api";

/**
 * POST /api/admin/voicollo-orders/{id} — the shop moves a chat order on: PATCH
 * /public-api/v1/orders/{id}, and Voicollo tells the customer in the chat (docs/03 §3).
 * The mirror changes when Voicollo's order.status_changed webhook arrives.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const refused = await adminGuard(request);
  if (refused) return refused;
  const id = decodeURIComponent((await params).id);
  const data = await request.formData().catch(() => null);
  const parsed = z.enum(VOICOLLO_ORDER_STATUSES).safeParse(data?.get("status"));
  if (!parsed.success || !/^[\w-]{1,100}$/.test(id)) return new Response("Bad request", { status: 400 });
  const result = await patchOrderStatus(id, parsed.data);
  const outcome = result.status !== null ? String(result.status) : (result.error ?? "failed");
  const reason = result.reason ? `&reason=${encodeURIComponent(result.reason)}` : "";
  return seeOther(
    `/admin/voicollo-orders?patched=${encodeURIComponent(id)}&status=${encodeURIComponent(outcome)}${reason}`,
  );
}
