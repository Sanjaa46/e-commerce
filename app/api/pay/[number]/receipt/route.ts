import { z } from "zod";
import { cappedFormData, formErrors, formOk, zodFieldErrors } from "@/lib/http/form";
import { attachReceipt, newAttempt } from "@/lib/payments/mock";
import { displayName, RECEIPT_MAX_BYTES, removeReceipt, saveReceipt, sniffReceipt } from "@/lib/payments/receipts";
import { payContext, settled } from "@/lib/payments/route";

const receiptInput = z.object({
  receipt: z.file("required").min(1, "required").max(RECEIPT_MAX_BYTES, "too_large"),
});

/**
 * POST /api/pay/[number]/receipt — «Баримт хавсаргах»: a JPG, PNG or PDF of the bank
 * transfer, up to 5 MB. The shop confirms it from /lab → Төлбөр.
 */
export async function POST(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const ctx = await payContext(request, params);
  if (ctx instanceof Response) return ctx;
  if (settled(ctx.state)) return formOk(request, ctx.resultPage);
  if (ctx.state === "bank") return formErrors(request, ctx.payPage, { form: "bank_pending" });
  // The form adds a little around the file; anything beyond that is refused unread.
  const data = await cappedFormData(request, RECEIPT_MAX_BYTES + 64 * 1024);
  if (data === "too_large") return formErrors(request, ctx.payPage, { receipt: "too_large" });
  const parsed = receiptInput.safeParse({ receipt: data?.get("receipt") });
  if (!parsed.success) return formErrors(request, ctx.payPage, zodFieldErrors(parsed.error));
  const file = parsed.data.receipt;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffReceipt(bytes);
  if (!type) return formErrors(request, ctx.payPage, { receipt: "type" });

  const attempt =
    ctx.payment && ctx.payment.method === "transfer" && (ctx.state === "pending" || ctx.state === "receipt")
      ? ctx.payment
      : await newAttempt(ctx.order, "transfer");
  const stored = await saveReceipt(attempt.id, bytes, type);
  await attachReceipt(attempt, stored, { name: displayName(file.name), size: file.size, type: type.ext });
  // A second receipt replaces the first.
  if (attempt.receiptPath && attempt.receiptPath !== stored) await removeReceipt(attempt.receiptPath);
  return formOk(request, ctx.resultPage);
}
