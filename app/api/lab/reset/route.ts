import { hasLabAccess } from "@/lib/auth/lab-access";
import { isSameOrigin, seeOther } from "@/lib/http/request";
import { LAB_SETTING, writeLabSetting } from "@/lib/lab/settings";
import { clearReceipts } from "@/lib/payments/receipts";
import { resetDatabase } from "@/lib/seed/seed";

/** /lab → «Өгөгдлийг сэргээх»: restore the fixtures in one transaction (docs/04). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  const data = await request.formData().catch(() => null);
  const now = new Date();
  const result = await resetDatabase({ now, clearLogs: data?.get("logs") === "1" });
  await clearReceipts(); // the fixtures have none, and their payment ids start again
  await writeLabSetting(LAB_SETTING.dataResetAt, now.toISOString());
  const query = new URLSearchParams({
    reset: "done",
    products: String(result.products),
    variants: String(result.variants),
    orders: String(result.orders),
  });
  return seeOther(`/lab?${query}`);
}
