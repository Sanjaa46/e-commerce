/*
 * The rules of the mock gateway that need no database: the test cards, the card
 * checks, and the state a payment page or result page is in (docs/02 §10.6).
 * Nothing real is ever charged.
 */

export const TEST_CARDS = {
  "4242424242424242": "succeeds",
  "4000000000000002": "declined",
  "4000000000003220": "three_d_secure",
  "4000000000009995": "pending",
} as const;
export type CardOutcome = (typeof TEST_CARDS)[keyof typeof TEST_CARDS];

/** The 3-D Secure code the mock bank accepts. */
export const OTP_CODE = "123456";
/** Wrong codes before the bank gives up on the attempt. */
export const OTP_TRIES = 3;

/** Payment methods a waiting order may switch between (cash is decided at checkout). */
export const ONLINE_METHODS = ["qpay", "card", "transfer"] as const;
export type OnlineMethod = (typeof ONLINE_METHODS)[number];

export function isOnlineMethod(method: string): method is OnlineMethod {
  return (ONLINE_METHODS as readonly string[]).includes(method);
}

/** Card number digits from what a person typed (spaces and dashes allowed). */
export function cardDigits(raw: string): string {
  return raw.replace(/[\s-]/g, "");
}

export function luhnValid(digits: string): boolean {
  if (!/^\d{12,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/** MM/YY (or MM/YYYY) not yet past: a card is valid through the end of its month. */
export function expiryValid(value: string, now = new Date()): boolean {
  const m = /^(\d{1,2})\s*\/\s*(\d{2}|\d{4})$/.exec(value.trim());
  if (!m) return false;
  const month = Number(m[1]);
  const year = m[2]!.length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
  if (month < 1 || month > 12) return false;
  return Date.UTC(year, month, 1) > now.getTime();
}

export function cardOutcome(digits: string): CardOutcome | "unknown" {
  return (TEST_CARDS as Record<string, CardOutcome>)[digits] ?? "unknown";
}

/** `4242 4242 4242 4242` */
export function groupDigits(digits: string): string {
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

/*
 * A pending attempt moves through stages kept in `payment.meta.stage`:
 * none (waiting for the customer), `otp` (3-D Secure asked for a code), `bank`
 * (a card the bank is still confirming) and `receipt` (a transfer receipt is in).
 */
export type PaymentStage = "fresh" | "otp" | "bank" | "receipt";

export function paymentStage(payment: { meta: Record<string, unknown> | null } | null | undefined): PaymentStage {
  const stage = payment?.meta?.stage;
  return stage === "otp" || stage === "bank" || stage === "receipt" ? stage : "fresh";
}

/** What the pay and result pages show; also what the status poll compares. */
export type PayState = "paid" | "cod" | "failed" | "pending" | "otp" | "bank" | "receipt" | "closed";

export function payState(
  order: { status: string; paymentMethod: string },
  payment: { status: string; meta: Record<string, unknown> | null } | null | undefined,
): PayState {
  if (order.status === "cancelled" || order.status === "returned") return "closed";
  if (payment?.status === "paid" || payment?.status === "refunded") return "paid";
  if (order.paymentMethod === "cod") return "cod";
  if (order.status !== "awaiting_payment") return "paid";
  if (payment?.status === "failed") return "failed";
  const stage = paymentStage(payment);
  return stage === "fresh" ? "pending" : stage;
}

/** Failure reasons the pages explain; anything else reads as a plain failure. */
export const FAILURE_REASONS = ["declined", "three_d_secure", "lab", "other"] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];

export function failureReason(value: string | null | undefined): FailureReason {
  return (FAILURE_REASONS as readonly string[]).includes(value ?? "") ? (value as FailureReason) : "other";
}
