import { z } from "zod";
import { formErrors, formOk } from "@/lib/http/form";
import { ONLINE_METHODS } from "@/lib/payments/cards";
import { newAttempt } from "@/lib/payments/mock";
import { payContext, settled } from "@/lib/payments/route";

const methodInput = z.object({ method: z.enum(ONLINE_METHODS) });

/**
 * POST /api/pay/[number]/method — «Өөр аргаар төлөх»: start a fresh attempt with QPay,
 * a card or a transfer (also a new QPay code, or dropping a 3-D Secure step).
 */
export async function POST(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const ctx = await payContext(request, params);
  if (ctx instanceof Response) return ctx;
  if (settled(ctx.state)) return formOk(request, ctx.resultPage);
  // A card the bank is still confirming could be charged twice.
  if (ctx.state === "bank") return formErrors(request, ctx.payPage, { form: "bank_pending" });

  const data = await request.formData().catch(() => null);
  const parsed = methodInput.safeParse({ method: data?.get("method") });
  if (!parsed.success) return formErrors(request, ctx.payPage, { form: "invalid" });

  await newAttempt(ctx.order, parsed.data.method);
  return formOk(request, ctx.payPage);
}
