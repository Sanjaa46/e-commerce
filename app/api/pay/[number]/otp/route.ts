import { z } from "zod";
import { formErrors, formOk, zodFieldErrors } from "@/lib/http/form";
import { OTP_CODE, OTP_TRIES } from "@/lib/payments/cards";
import { countOtpTry, markFailed, markPaid } from "@/lib/payments/mock";
import { payContext, settled } from "@/lib/payments/route";

const otpInput = z.object({
  otp: z
    .string()
    .trim()
    .min(1, "required")
    .regex(/^\d{6}$/, "invalid"),
});

/** POST /api/pay/[number]/otp — the mock bank's 3-D Secure step: 123456 pays, three wrong codes fail. */
export async function POST(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const ctx = await payContext(request, params);
  if (ctx instanceof Response) return ctx;
  if (settled(ctx.state)) return formOk(request, ctx.resultPage);
  if (ctx.state !== "otp" || !ctx.payment) return formOk(request, ctx.payPage);

  const data = await request.formData().catch(() => null);
  const parsed = otpInput.safeParse({ otp: String(data?.get("otp") ?? "") });
  if (!parsed.success) return formErrors(request, ctx.payPage, zodFieldErrors(parsed.error));

  if (parsed.data.otp === OTP_CODE) {
    await markPaid(ctx.payment.id);
    return formOk(request, ctx.resultPage);
  }
  if ((await countOtpTry(ctx.payment)) >= OTP_TRIES) {
    await markFailed(ctx.payment.id, "three_d_secure");
    return formOk(request, ctx.resultPage);
  }
  return formErrors(request, ctx.payPage, { otp: "wrong" });
}
