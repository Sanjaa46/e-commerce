import { z } from "zod";
import { deliveryQuoteAnswer } from "@/lib/tools/answers";
import { runTool, toolJson, toolParams } from "@/lib/tools/route";

const input = z.object({
  area: z.string().trim().min(1).max(80),
  total_mnt: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
});

/** GET /api/tools/v1/delivery-quote?area=&total_mnt= — get_delivery_quote: fee and days for a district or aimag. */
export async function GET(request: Request) {
  const params = await toolParams(request);
  return runTool("get_delivery_quote", request, params, async () => {
    const parsed = input.safeParse({ area: params.area ?? "", total_mnt: params.total_mnt || undefined });
    if (!parsed.success) return toolJson({ error: "area (дүүрэг, аймаг) заавал; total_mnt нь бүхэл тоо." }, 400);
    const answer = await deliveryQuoteAnswer(parsed.data.area, parsed.data.total_mnt ?? null);
    return toolJson(answer.body, answer.status);
  });
}
