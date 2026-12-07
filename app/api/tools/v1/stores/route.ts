import { storesAnswer } from "@/lib/tools/answers";
import { runTool, toolJson } from "@/lib/tools/route";

/** GET /api/tools/v1/stores — get_stores: addresses, hours, phones, open now. */
export async function GET(request: Request) {
  return runTool("get_stores", request, {}, async () => {
    const answer = await storesAnswer();
    return toolJson(answer.body, answer.status);
  });
}
