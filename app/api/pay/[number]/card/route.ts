import { z } from "zod";
import { formErrors, formOk, zodFieldErrors } from "@/lib/http/form";
import { cardDigits, cardOutcome, expiryValid, luhnValid } from "@/lib/payments/cards";
import { markFailed, markPaid, newAttempt, sendOtp, setStage } from "@/lib/payments/mock";
import { payContext, settled } from "@/lib/payments/route";

const cardInput = z.object({
  cardNumber: z
    .string()
    .transform(cardDigits)
    .pipe(
      z
        .string()
        .min(1, "required")
        .regex(/^\d{12,19}$/, "invalid")
        .refine(luhnValid, "invalid")
        .refine((digits) => cardOutcome(digits) !== "unknown", "not_test"),
    ),
  expiry: z
    .string()
    .trim()
    .min(1, "required")
    .refine((value) => expiryValid(value), "invalid"),
  cvc: z
    .string()
    .trim()
    .min(1, "required")
    .regex(/^\d{3,4}$/, "invalid"),
});

/**
 * POST /api/pay/[number]/card — the mock card form. 4242… pays, …0002 is declined,
 * …3220 asks for the 3-D Secure code, …9995 waits for the bank (docs/02 §10.6).
 */
export async function POST(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const ctx = await payContext(request, params);
  if (ctx instanceof Response) return ctx;
  if (settled(ctx.state)) return formOk(request, ctx.resultPage);
  if (ctx.state === "bank") return formErrors(request, ctx.payPage, { form: "bank_pending" });

  const data = await request.formData().catch(() => null);
  const parsed = cardInput.safeParse({
    cardNumber: String(data?.get("cardNumber") ?? ""),
    expiry: String(data?.get("expiry") ?? ""),
    cvc: String(data?.get("cvc") ?? ""),
  });
  if (!parsed.success) return formErrors(request, ctx.payPage, zodFieldErrors(parsed.error));

  const digits = parsed.data.cardNumber;
  const cardLast4 = digits.slice(-4);
  // A waiting card attempt is reused; after a failure, a dropped code or another method, a new one starts.
  const attempt =
    ctx.payment && ctx.payment.method === "card" && ctx.state === "pending"
      ? ctx.payment
      : await newAttempt(ctx.order, "card");

  switch (cardOutcome(digits)) {
    case "succeeds":
      await markPaid(attempt.id, { cardLast4 });
      return formOk(request, ctx.resultPage);
    case "declined":
      await markFailed(attempt.id, "declined", { cardLast4 });
      return formOk(request, ctx.resultPage);
    case "three_d_secure":
      await setStage(attempt, "otp", { cardLast4, meta: { otpTries: 0 } });
      await sendOtp(ctx.order);
      return formOk(request, ctx.payPage);
    case "pending":
      await setStage(attempt, "bank", { cardLast4 });
      return formOk(request, ctx.resultPage);
    default:
      return formErrors(request, ctx.payPage, { cardNumber: "not_test" });
  }
}
