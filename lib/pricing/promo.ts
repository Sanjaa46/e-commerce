/*
 * Promo-code rules (docs/04 §7), shared by checkout, the seed and the
 * `check_promo_code` tool, so all three agree on every discount.
 */

export type PromoRule = {
  code: string;
  kind: "percent" | "amount" | "free_delivery";
  value: number;
  minTotalMnt: number | null;
  firstOrderOnly: boolean;
  validFrom: Date;
  validTo: Date;
  maxUses: number | null;
  used: number;
};

export type PromoRefusal = "not_found" | "not_started" | "expired" | "exhausted" | "min_total" | "first_order_only";

export type PromoResult =
  | {
      ok: true;
      code: string;
      kind: PromoRule["kind"];
      discountMnt: number;
      freeDelivery: boolean;
      /** Conditions the caller could not check (no customer known). */
      conditions: "first_order_only"[];
    }
  | { ok: false; code: string; reason: PromoRefusal; minTotalMnt?: number; validTo?: Date };

export function normalizePromoCode(input: string): string {
  return input.normalize("NFKC").replace(/\s+/g, "").toUpperCase();
}

export function evaluatePromo(
  rule: PromoRule | undefined,
  context: { code: string; subtotalMnt: number; now: Date; isFirstOrder: boolean | null },
): PromoResult {
  const code = normalizePromoCode(context.code);
  if (!rule) return { ok: false, code, reason: "not_found" };
  const t = context.now.getTime();
  if (t < rule.validFrom.getTime()) return { ok: false, code, reason: "not_started" };
  if (t > rule.validTo.getTime()) return { ok: false, code, reason: "expired", validTo: rule.validTo };
  if (rule.maxUses !== null && rule.used >= rule.maxUses) return { ok: false, code, reason: "exhausted" };
  if (rule.minTotalMnt !== null && context.subtotalMnt < rule.minTotalMnt)
    return { ok: false, code, reason: "min_total", minTotalMnt: rule.minTotalMnt };
  if (rule.firstOrderOnly && context.isFirstOrder === false) return { ok: false, code, reason: "first_order_only" };

  const discountMnt =
    rule.kind === "percent"
      ? Math.floor((context.subtotalMnt * rule.value) / 100)
      : rule.kind === "amount"
        ? Math.min(rule.value, context.subtotalMnt)
        : 0;
  return {
    ok: true,
    code,
    kind: rule.kind,
    discountMnt,
    freeDelivery: rule.kind === "free_delivery",
    conditions: rule.firstOrderOnly && context.isFirstOrder === null ? ["first_order_only"] : [],
  };
}
