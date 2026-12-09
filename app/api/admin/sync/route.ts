import { z } from "zod";
import { adminGuard } from "@/lib/admin/guard";
import { seeOther } from "@/lib/http/request";
import { stashReveal } from "@/lib/lab/reveal";
import { pushProducts, putFaq } from "@/lib/voicollo/public-api";

/** POST /api/admin/sync — push the catalog (or only stock) or the FAQ to Voicollo; the page shows Voicollo's per-row results once. */
export async function POST(request: Request) {
  const refused = await adminGuard(request);
  if (refused) return refused;
  const data = await request.formData().catch(() => null);
  const parsed = z.enum(["catalog", "stock", "faq"]).safeParse(data?.get("action"));
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  const action = parsed.data;
  const push = action === "faq" ? await putFaq() : await pushProducts({ stockOnly: action === "stock" });
  const result = { kind: action, push };
  return seeOther(`/admin/sync?result=${stashReveal(JSON.stringify(result))}`);
}
