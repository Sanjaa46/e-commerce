import { z } from "zod";
import { adminGuard } from "@/lib/admin/guard";
import { seeOther } from "@/lib/http/request";
import { stashReveal } from "@/lib/lab/reveal";
import { pushProducts, putFaq } from "@/lib/voicollo/public-api";

/** POST /api/admin/sync — push the catalog (or only stock) or the FAQ to Voicollo; the page shows the per-row results once. */
export async function POST(request: Request) {
  const refused = await adminGuard(request);
  if (refused) return refused;
  const data = await request.formData().catch(() => null);
  const parsed = z.enum(["catalog", "stock", "faq"]).safeParse(data?.get("action"));
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  const action = parsed.data;
  const result =
    action === "faq"
      ? { kind: action, faq: await putFaq() }
      : { kind: action, push: await pushProducts({ stockOnly: action === "stock" }) };
  return seeOther(`/admin/sync?result=${stashReveal(JSON.stringify(result))}`);
}
