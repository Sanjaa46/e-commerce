import { brokenFeed } from "@/lib/feeds/respond";
import { logged } from "@/lib/lab/inbound";

/** GET /feeds/broken/empty — a broken answer Voicollo must handle (docs/03 §2.2). */
export async function GET(request: Request) {
  return logged("feed", request, async (meta) => {
    meta.note = "broken on purpose: empty";
    return brokenFeed("empty", request);
  });
}
