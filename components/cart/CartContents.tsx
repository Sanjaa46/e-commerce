"use client";

import { Minus, Plus, Trash } from "@phosphor-icons/react";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { formatMnt } from "@/lib/i18n/format";
import { useCart } from "./CartContext";

function withLang(href: string, locale: string) {
  return locale === "en" ? `${href}${href.includes("?") ? "&" : "?"}lang=en` : href;
}

/** Lines, promo code, free-delivery progress and totals — shared by the drawer and /cart. */
export function CartContents({ locale, variant }: { locale: string; variant: "drawer" | "page" }) {
  const t = useTranslations("cart");
  const cart = useCart();
  const [code, setCode] = useState("");
  const [promoError, setPromoError] = useState<string | null>(null);

  if (cart.lines.length === 0) {
    return (
      <div className="cart-empty">
        <p className="t-h3">{t("empty")}</p>
        <p className="lab-muted">{t("emptyHint")}</p>
        <Link href={withLang("/catalog", locale)} className="btn btn-ink" onClick={() => cart.setOpen(false)}>
          {t("browse")}
        </Link>
      </div>
    );
  }

  const submitPromo = async (event: FormEvent) => {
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

  const promoMessage = (reason: string, minTotal?: number) =>
    t.has(`promoErrors.${reason}`)
      ? t(`promoErrors.${reason}`, { amount: formatMnt(minTotal ?? 0) })
      : t("promoErrors.invalid");

  const progress = Math.min(100, Math.round((cart.valueMnt / cart.freeDeliveryFromMnt) * 100));

  return (
    <div className={`cart-contents cart-contents-${variant}`}>
      <ul className="cart-lines">
        {cart.lines.map((line) => (
          <li key={line.id} className="cart-line" data-sku={line.sku}>
            <Link
              href={withLang(`/product/${line.slug}`, locale)}
              className="cart-line-media"
              onClick={() => cart.setOpen(false)}
              tabIndex={-1}
              aria-hidden="true"
            >
              {line.image ? <Image src={line.image} alt="" fill sizes="96px" className="cart-line-img" /> : null}
            </Link>
            <div className="cart-line-body">
              <Link
                href={withLang(`/product/${line.slug}`, locale)}
                className="cart-line-name"
                onClick={() => cart.setOpen(false)}
              >
                {line.name}
              </Link>
              {line.options ? <p className="cart-line-options">{line.options}</p> : null}
              <p className="cart-line-price">
                <span className="price">{formatMnt(line.unitPriceMnt)}</span>
                {line.compareAtMnt ? <s className="price-old">{formatMnt(line.compareAtMnt)}</s> : null}
              </p>
              {!line.available ? (
                <p className="field-msg">{t("unavailable")}</p>
              ) : line.stock !== null && line.stock <= 3 ? (
                <p className="cart-line-low">{t("lowStock", { count: line.stock })}</p>
              ) : null}
              <div className="cart-line-actions">
                <div className="stepper" role="group" aria-label={`${t("qty")}: ${line.name}`}>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={t("decrease")}
                    disabled={cart.busy}
                    onClick={() => cart.setQty(line.id, line.qty - 1)}
                  >
                    <Minus size={16} weight="light" aria-hidden="true" />
                  </button>
                  <output className="stepper-value" aria-live="polite">
                    {line.qty}
                  </output>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={t("increase")}
                    disabled={cart.busy || line.qty >= line.maxQty}
                    onClick={() => cart.setQty(line.id, line.qty + 1)}
                  >
                    <Plus size={16} weight="light" aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => cart.remove(line.id)}
                  aria-label={t("removeItem", { name: line.name })}
                >
                  <Trash size={16} weight="light" aria-hidden="true" />
                  {t("remove")}
                </button>
              </div>
            </div>
            <p className="cart-line-total price">{formatMnt(line.lineTotalMnt)}</p>
          </li>
        ))}
      </ul>

      <div className="cart-summary">
        <div className="free-progress" aria-live="polite">
          <p>
            {cart.toFreeDeliveryMnt > 0
              ? t("freeProgress", { amount: formatMnt(cart.toFreeDeliveryMnt) })
              : t("freeReached")}
          </p>
          <div className="free-progress-bar" aria-hidden="true">
            <i style={{ width: `${cart.toFreeDeliveryMnt > 0 ? progress : 100}%` }} />
          </div>
        </div>

        {cart.promo?.ok ? (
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
        ) : (
          <form className="promo-form" onSubmit={submitPromo} noValidate>
            <label htmlFor={`promo-${variant}`} className="label">
              {t("promo")}
            </label>
            <div className="promo-row">
              <input
                id={`promo-${variant}`}
                className="input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                aria-invalid={promoError || (cart.promo && !cart.promo.ok) ? true : undefined}
                aria-describedby={promoError || (cart.promo && !cart.promo.ok) ? `promo-${variant}-msg` : undefined}
              />
              <button type="submit" className="btn btn-line" disabled={cart.busy}>
                {t("promoApply")}
              </button>
            </div>
            {promoError ? (
              <p id={`promo-${variant}-msg`} className="field-msg" role="alert">
                {promoMessage(promoError)}
              </p>
            ) : cart.promo && !cart.promo.ok ? (
              <p id={`promo-${variant}-msg`} className="field-msg">
                «{cart.promo.code}» — {promoMessage(cart.promo.reason, cart.promo.minTotalMnt)}
              </p>
            ) : null}
          </form>
        )}

        <dl className="cart-totals">
          <div>
            <dt>{t("subtotal")}</dt>
            <dd className="price">{formatMnt(cart.subtotalMnt)}</dd>
          </div>
          {cart.discountMnt > 0 ? (
            <div>
              <dt>{t("discount")}</dt>
              <dd className="price">{formatMnt(-cart.discountMnt)}</dd>
            </div>
          ) : null}
          <div className="cart-total">
            <dt>{t("total")}</dt>
            <dd className="price" data-testid="cart-value">
              {formatMnt(cart.valueMnt)}
            </dd>
          </div>
        </dl>
        <p className="t-small lab-muted">{t("deliveryNote")}</p>
        <div className="cart-cta">
          <Link
            href={withLang("/checkout", locale)}
            className="btn btn-ink btn-block"
            onClick={() => cart.setOpen(false)}
          >
            {t("checkout")}
          </Link>
          {variant === "drawer" ? (
            <Link
              href={withLang("/cart", locale)}
              className="btn btn-line btn-block"
              onClick={() => cart.setOpen(false)}
            >
              {t("viewCart")}
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
