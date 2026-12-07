import { z } from "zod";
import { callbackAnswer } from "@/lib/tools/answers";
import { runTool, toolJson, toolParams } from "@/lib/tools/route";

const input = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(1).max(30),
  topic: z.string().trim().max(200).optional(),
});

/** POST /api/tools/v1/callback-requests { name, phone, topic } — request_callback. */
export async function POST(request: Request) {
  const params = await toolParams(request);
  return runTool("request_callback", request, params, async () => {
    const parsed = input.safeParse({
      name: params.name ?? "",
      phone: params.phone ?? "",
      topic: params.topic || undefined,
    });
    if (!parsed.success) return toolJson({ error: "name ба phone заавал." }, 400);
    const answer = await callbackAnswer(parsed.data.name, parsed.data.phone, parsed.data.topic ?? null);
    return toolJson(answer.body, answer.status);
  });
}
