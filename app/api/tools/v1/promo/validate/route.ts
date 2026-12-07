import { z } from "zod";
import { promoAnswer } from "@/lib/tools/answers";
import { runTool, toolJson, toolParams } from "@/lib/tools/route";

const input = z.object({
  code: z.string().trim().min(1).max(40),
  total_mnt: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
});

/** POST /api/tools/v1/promo/validate { code, total_mnt } — check_promo_code. */
export async function POST(request: Request) {
  const params = await toolParams(request);
  return runTool("check_promo_code", request, params, async () => {
    const parsed = input.safeParse({ code: params.code ?? "", total_mnt: params.total_mnt || undefined });
    if (!parsed.success) return toolJson({ error: "code заавал; total_mnt нь бүхэл тоо." }, 400);
    const answer = await promoAnswer(parsed.data.code, parsed.data.total_mnt ?? null);
    return toolJson(answer.body, answer.status);
  });
}
