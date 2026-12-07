import { absoluteUrl } from "@/lib/site";
import { hugeOrderAnswer, orderStatusAnswer } from "@/lib/tools/answers";
import { runTool, toolJson, wait } from "@/lib/tools/route";

/** `tal-10023`, `TAL 10023` or `10023` → `TAL-10023`; the failure switches keep their names. */
function orderNumber(raw: string): string | null {
  const value = decodeURIComponent(raw).trim().toUpperCase().replace(/\s+/g, "-");
  if (/^\d{4,8}$/.test(value)) return `TAL-${value}`;
  return /^TAL-[A-Z0-9]{1,10}$/.test(value) ? value : null;
}

/**
 * GET /api/tools/v1/orders/{order_number} — get_site_order_status (docs/03 §4), with
 * the failure switches: TAL-0000 404 · TAL-SLOW 6 s · TAL-HUGE 40 KB · TAL-ERROR 500 ·
 * TAL-MOVED 302.
 */
export async function GET(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const raw = (await params).number;
  const number = orderNumber(raw);
  return runTool("get_site_order_status", request, { order_number: raw }, async () => {
    if (!number) return toolJson({ error: "Захиалгын дугаар буруу байна. Жишээ нь TAL-10023." }, 400);
    switch (number) {
      case "TAL-0000":
        return toolJson({ error: "Захиалга олдсонгүй" }, 404);
      case "TAL-SLOW":
        await wait(6000, request.signal);
        return toolJson({ order_number: "TAL-SLOW", status: "Бэлтгэж буй" });
      case "TAL-HUGE":
        return toolJson(hugeOrderAnswer());
      case "TAL-ERROR":
        return toolJson({ error: "Дотоод алдаа гарлаа." }, 500);
      case "TAL-MOVED":
        return new Response(null, {
          status: 302,
          headers: { location: absoluteUrl(`/order/track?number=${number}`), "cache-control": "no-store" },
        });
    }
    const answer = await orderStatusAnswer(number);
    return toolJson(answer.body, answer.status);
  });
}
