"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { formatMnt } from "@/lib/i18n/format";
import { useCart } from "./CartContext";

/** The promo code field shared by the drawer, /cart and the checkout summary. */
export function PromoField({ id }: { id: string }) {
  const t = useTranslations("cart");
  const cart = useCart();
  const [code, setCode] = useState("");
  const [promoError, setPromoError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!code.trim()) return;
    const result = await cart.applyPromo(code);
    if (result.ok) {
      setPromoError(null);
      setCode("");
    } else {
      setPromoError(result.error);
    }
  };

  const message = (reason: string, minTotal?: number) =>
    t.has(`promoErrors.${reason}`)
      ? t(`promoErrors.${reason}`, { amount: formatMnt(minTotal ?? 0) })
      : t("promoErrors.invalid");

  if (cart.promo?.ok) {
    return (
      <div className="promo-applied">
        <p>
          {t("promoApplied", { code: cart.promo.code })}
          {cart.promo.conditions.includes("first_order_only") ? (
            <span className="t-small lab-muted"> · {t("firstOrderNote")}</span>
          ) : null}
        </p>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => cart.removePromo()}>
          {t("promoRemove")}
        </button>
      </div>
    );
  }
  const refused = cart.promo && !cart.promo.ok ? cart.promo : null;
  return (
    <form className="promo-form" onSubmit={submit} noValidate>
      <label htmlFor={id} className="label">
        {t("promo")}
      </label>
      <div className="promo-row">
        <input
          id={id}
          className="input"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          aria-invalid={promoError || refused ? true : undefined}
          aria-describedby={promoError || refused ? `${id}-msg` : undefined}
        />
        <button type="submit" className="btn btn-line" disabled={cart.busy}>
          {t("promoApply")}
        </button>
      </div>
      {promoError ? (
        <p id={`${id}-msg`} className="field-msg" role="alert">
          {message(promoError)}
        </p>
      ) : refused ? (
        <p id={`${id}-msg`} className="field-msg">
          «{refused.code}» — {message(refused.reason, refused.minTotalMnt)}
        </p>
      ) : null}
    </form>
  );
}
