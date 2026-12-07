import { brokenFeed } from "@/lib/feeds/respond";
import { logged } from "@/lib/lab/inbound";

/** GET /feeds/broken/slow — a broken answer Voicollo must handle (docs/03 §2.2). */
export async function GET(request: Request) {
  return logged("feed", request, async (meta) => {
    meta.note = "broken on purpose: slow";
    return brokenFeed("slow", request);
  });
}
