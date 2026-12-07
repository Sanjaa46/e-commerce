import { storeStockAnswer } from "@/lib/tools/answers";
import { runTool, toolJson } from "@/lib/tools/route";

/** GET /api/tools/v1/stock/{sku} — get_store_stock: a variant's stock in each store, or a product's variants. */
export async function GET(request: Request, { params }: { params: Promise<{ sku: string }> }) {
  const sku = decodeURIComponent((await params).sku).trim();
  return runTool("get_store_stock", request, { sku }, async () => {
    if (!/^[A-Za-z0-9-]{3,40}$/.test(sku))
      return toolJson({ error: "Барааны код буруу байна. Жишээ нь TAL-W-SW-003-CAM-M." }, 400);
    const answer = await storeStockAnswer(sku);
    return toolJson(answer.body, answer.status);
  });
}
