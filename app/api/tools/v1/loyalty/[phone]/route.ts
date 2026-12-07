import { loyaltyAnswer } from "@/lib/tools/answers";
import { runTool, toolJson } from "@/lib/tools/route";

/** GET /api/tools/v1/loyalty/{phone} — get_loyalty_points. */
export async function GET(request: Request, { params }: { params: Promise<{ phone: string }> }) {
  const phone = decodeURIComponent((await params).phone);
  return runTool("get_loyalty_points", request, { phone }, async () => {
    const answer = await loyaltyAnswer(phone);
    return toolJson(answer.body, answer.status);
  });
}
