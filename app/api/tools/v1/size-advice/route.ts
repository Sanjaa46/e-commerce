import { z } from "zod";
import { sizeAdviceAnswer } from "@/lib/tools/answers";
import { runTool, toolJson, toolParams } from "@/lib/tools/route";

const input = z.object({
  height_cm: z.coerce.number().int().min(100).max(230),
  weight_kg: z.coerce.number().int().min(20).max(250),
  fit: z.string().trim().max(60).optional(),
});

/** GET /api/tools/v1/size-advice?height_cm=&weight_kg=&fit= — get_size_advice. */
export async function GET(request: Request) {
  const params = await toolParams(request);
  return runTool("get_size_advice", request, params, async () => {
    const parsed = input.safeParse({
      height_cm: params.height_cm,
      weight_kg: params.weight_kg,
      fit: params.fit || undefined,
    });
    if (!parsed.success)
      return toolJson({ error: "height_cm (100–230) ба weight_kg (20–250) бүхэл тоогоор заавал." }, 400);
    const answer = sizeAdviceAnswer(parsed.data.height_cm, parsed.data.weight_kg, parsed.data.fit ?? null);
    return toolJson(answer.body, answer.status);
  });
}
