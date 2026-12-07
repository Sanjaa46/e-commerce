import { adminGuard } from "@/lib/admin/guard";
import { cancelExpiredUnpaid } from "@/lib/admin/orders";
import { seeOther } from "@/lib/http/request";

/** POST /api/admin/orders/cancel-expired — unpaid orders past their payment window are cancelled; their stock comes back. */
export async function POST(request: Request) {
  const refused = await adminGuard(request);
  if (refused) return refused;
  const numbers = await cancelExpiredUnpaid();
  return seeOther(`/admin/orders?cancelled=${numbers.length}`);
}
