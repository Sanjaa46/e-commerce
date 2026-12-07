import { z } from "zod";
import { adminGuard } from "@/lib/admin/guard";
import { ADMIN_STATUSES, setOrderStatus } from "@/lib/admin/orders";
import { seeOther } from "@/lib/http/request";

/** POST /api/admin/orders/{number} — move a site order on (a text goes to the customer for shipped, delivered, cancelled). */
export async function POST(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const refused = await adminGuard(request);
  if (refused) return refused;
  const number = decodeURIComponent((await params).number);
  const data = await request.formData().catch(() => null);
  const parsed = z.enum(ADMIN_STATUSES).safeParse(data?.get("status"));
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  const result = await setOrderStatus(number, parsed.data);
  if (!result) return new Response("Not found", { status: 404 });
  return seeOther(`/admin/orders/${encodeURIComponent(number)}?saved=1&released=${result.released}`);
}
