import { eq } from "drizzle-orm";
import { hasLabAccess } from "@/lib/auth/lab-access";
import { getDb } from "@/lib/db/client";
import { payments } from "@/lib/db/schema";
import { readReceipt } from "@/lib/payments/receipts";

/** GET /api/lab/receipts/[id] — a transfer receipt as the customer uploaded it (lab only). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return new Response("Not found", { status: 404 });
  const payment = await getDb().select().from(payments).where(eq(payments.id, id)).get();
  const receipt = payment?.receiptPath ? await readReceipt(payment.receiptPath) : null;
  if (!payment || !receipt) return new Response("Not found", { status: 404 });
  const filename = `${payment.reference}-receipt.${receipt.type.ext}`;
  return new Response(new Uint8Array(receipt.bytes), {
    headers: {
      "content-type": receipt.type.mime,
      // Pictures open in the tab; PDFs download rather than render inside the site.
      "content-disposition": `${receipt.type.ext === "pdf" ? "attachment" : "inline"}; filename="${filename}"`,
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "cache-control": "private, no-store",
    },
  });
}
