import { hasLabAccess } from "@/lib/auth/lab-access";
import { later } from "@/lib/http/later";
import { isSameOrigin, seeOther } from "@/lib/http/request";
import { LAB_SETTING, writeLabSetting } from "@/lib/lab/settings";
import { clearReceipts } from "@/lib/payments/receipts";
import { resetDatabase } from "@/lib/seed/seed";
import { publicApi, pushProducts } from "@/lib/voicollo/public-api";

/**
 * /lab/reset → «Өгөгдлийг сэргээх»: restore the fixtures in one transaction (docs/04),
 * then — when Voicollo's API is set up — push the restored catalog again, so the two
 * sides do not drift apart (docs/01 §10). The push runs after the answer; its calls
 * show in /admin/sync.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  const data = await request.formData().catch(() => null);
  const now = new Date();
  const result = await resetDatabase({ now, clearLogs: data?.get("logs") === "1" });
  await clearReceipts(); // the fixtures have none, and their payment ids start again
  await writeLabSetting(LAB_SETTING.dataResetAt, now.toISOString());
  const api = await publicApi();
  const push = data?.get("push") === "1" && Boolean(api.base && api.key);
  if (push) later(() => pushProducts({ now }));
  const query = new URLSearchParams({
    reset: "done",
    products: String(result.products),
    variants: String(result.variants),
    orders: String(result.orders),
    push: push ? "started" : "skipped",
  });
  return seeOther(`/lab/reset?${query}`);
}
