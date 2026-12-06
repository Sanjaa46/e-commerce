"use client";

import { ChatCircleText, Minus, Plus, Ruler } from "@phosphor-icons/react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCart } from "@/components/cart/CartContext";
import { openVoicollo } from "@/components/voicollo/bridge";
import { deliveryFeeFor, deliveryWindow, type AreaRule, type DeliveryRules } from "@/lib/delivery/quote";
import { formatDate, formatMnt, ubIsoDate } from "@/lib/i18n/format";

export type BuyVariant = {
  id: number;
  sku: string;
  size: string | null;
  sizeLabel: string | null;
  colorKey: string | null;
  colorName: string | null;
  colorHex: string | null;
  amountLabel: string | null;
  priceMnt: number;
  stock: number | null;
  stores: { name: string; qty: number }[];
};

export type BuyBoxProps = {
  name: string;
  compareAtPriceMnt: number | null;
  variants: BuyVariant[];
  initialVariantId: number | null;
  initialColor: string | null;
  sizeGuide: boolean;
  isGiftCard: boolean;
  delivery: { areas: (AreaRule & { label: string })[]; rules: DeliveryRules; closed: string[] };
  /** Server-rendered stars and review link, shown beside the price (docs/02 §10.3). */
  rating?: ReactNode;
};

const LOW = 3;

export function BuyBox(props: BuyBoxProps) {
  const t = useTranslations("product");
  const cart = useCart();
  const { variants } = props;
  const colors = useMemo(() => {
    const seen = new Map<string, { key: string; name: string; hex: string; soldOut: boolean }>();
    for (const v of variants) {
      if (!v.colorKey) continue;
      const available = v.stock === null || v.stock > 0;
      const current = seen.get(v.colorKey);
      if (current) current.soldOut = current.soldOut && !available;
      else
        seen.set(v.colorKey, {
          key: v.colorKey,
          name: v.colorName ?? v.colorKey,
          hex: v.colorHex ?? "#999",
          soldOut: !available,
        });
    }
    return [...seen.values()];
  }, [variants]);
  const sizes = useMemo(
    () => [...new Set(variants.map((v) => v.size).filter((s): s is string => Boolean(s)))],
    [variants],
  );
  const amounts = useMemo(() => variants.filter((v) => v.amountLabel), [variants]);

  const initial = variants.find((v) => v.id === props.initialVariantId) ?? null;
  const [color, setColor] = useState<string | null>(
    initial?.colorKey ?? props.initialColor ?? colors.find((c) => !c.soldOut)?.key ?? colors[0]?.key ?? null,
  );
  const [size, setSize] = useState<string | null>(initial?.size ?? (sizes.length === 1 ? sizes[0]! : null));
  const [amountId, setAmountId] = useState<number | null>(initial?.amountLabel ? initial.id : (amounts[0]?.id ?? null));
  const [qty, setQty] = useState(1);
  const [areaId, setAreaId] = useState(props.delivery.areas[0]?.id ?? "");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sizeGroup = useRef<HTMLDivElement>(null);
  const buyRow = useRef<HTMLDivElement>(null);
  const [showSticky, setShowSticky] = useState(false);

  // The phone's sticky bar appears only once the main button has scrolled away. A scroll
  // check (one per frame) rather than an IntersectionObserver: a fast fling can carry the
  // button from below the screen to above it without it ever intersecting.
  useEffect(() => {
    const row = buyRow.current;
    if (!row) return;
    let frame = 0;
    const check = () => {
      frame = 0;
      setShowSticky(row.getBoundingClientRect().bottom < 0);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    // First look in the next frame, not during hydration (which would force a layout there);
    // it catches a page that opens already scrolled, as after Back.
    frame = requestAnimationFrame(check);
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const selected: BuyVariant | null = useMemo(() => {
    if (amounts.length) return variants.find((v) => v.id === amountId) ?? null;
    if (variants.length === 1 && !variants[0]!.size && !variants[0]!.colorKey) return variants[0]!;
    return (
      variants.find((v) => (colors.length ? v.colorKey === color : true) && (sizes.length ? v.size === size : true)) ??
      null
    );
  }, [amounts.length, amountId, variants, colors.length, color, sizes.length, size]);

  const sizeState = (s: string) => {
    const v = variants.find((x) => x.size === s && (colors.length ? x.colorKey === color : true));
    return v ? (v.stock === null || v.stock > 0 ? "ok" : "out") : "none";
  };

  const price = selected?.priceMnt ?? Math.min(...variants.map((v) => v.priceMnt));
  const fromPrice = !selected && new Set(variants.map((v) => v.priceMnt)).size > 1;
  const allSoldOut = variants.length > 0 && variants.every((v) => v.stock !== null && v.stock <= 0);
  const soldOut = allSoldOut || (selected ? selected.stock !== null && selected.stock <= 0 : false);
  const maxQty = selected ? (selected.stock === null ? 10 : Math.max(1, Math.min(10, selected.stock))) : 10;
  const needsSize = sizes.length > 1 && !size && !allSoldOut;

  const area = props.delivery.areas.find((a) => a.id === areaId) ?? props.delivery.areas[0];
  const deliveryText = useMemo(() => {
    if (!area) return "";
    const now = new Date();
    const win = deliveryWindow(area, now, props.delivery.rules, props.delivery.closed);
    const today = ubIsoDate(now);
    const tomorrow = ubIsoDate(new Date(now.getTime() + 86_400_000));
    const day = (iso: string) =>
      iso === today
        ? t("today")
        : iso === tomorrow
          ? t("tomorrow")
          : t("on", { date: formatDate(new Date(`${iso}T12:00:00+08:00`)) });
    const when =
      win.from === win.to
        ? day(win.from)
        : t("between", {
            from: formatDate(new Date(`${win.from}T12:00:00+08:00`)),
            to: formatDate(new Date(`${win.to}T12:00:00+08:00`)),
          });
    if (area.type === "pickup") return t("pickup", { when });
    const fee = deliveryFeeFor(area, price * qty);
    return t("deliver", { fee: fee === 0 ? t("free") : formatMnt(fee), when });
  }, [area, props.delivery, price, qty, t]);

  const add = async () => {
    if (!selected) {
      setError(t("chooseSize"));
      sizeGroup.current?.querySelector<HTMLElement>("input")?.focus();
      return;
    }
    setAdding(true);
    setError(null);
    const label = [props.name, selected.colorName, selected.sizeLabel, selected.amountLabel]
      .filter(Boolean)
      .join(" · ");
    const result = await cart.add(selected.id, qty, label);
    setAdding(false);
    if (!result.ok) setError(t("soldOutOption"));
  };

  const stockLine = () => {
    if (needsSize)
      return (
        <p className="stock-line" data-state="choose">
          {t("chooseSize")}
        </p>
      );
    if (!selected) return null;
    if (soldOut) {
      const stores = selected.stores.filter((s) => s.qty > 0);
      return (
        <div className="stock-line" data-state="out">
          <p>
            <span className="lab-light" data-tone="idle" aria-hidden="true" />
            {t("soldOut")}
          </p>
          <p className="stock-stores">
            {stores.length
              ? t("inStores", { list: stores.map((s) => t("storeQty", { store: s.name, qty: s.qty })).join(" · ") })
              : t("notInStores")}
          </p>
        </div>
      );
    }
    if (selected.stock !== null && selected.stock <= LOW) {
      return (
        <p className="stock-line" data-state="low">
          <span className="lab-light" data-tone="warn" aria-hidden="true" />
          {t("fewLeft", { count: selected.stock })}
        </p>
      );
    }
    return (
      <p className="stock-line" data-state="ok">
        <span className="lab-light" data-tone="ok" aria-hidden="true" />
        {t("inStock")}
      </p>
    );
  };

  const onSale = props.compareAtPriceMnt !== null && props.compareAtPriceMnt > price && !amounts.length;
  const deliveryNotes = [
    area?.cashOnDelivery ? t("cod") : null,
    area && area.type !== "pickup" && area.freeFromMnt ? t("freeFrom", { amount: formatMnt(area.freeFromMnt) }) : null,
  ].filter((n): n is string => n !== null);

  return (
    <div className="buybox">
      <div className="price-row">
        <p className="buybox-price" aria-live="polite">
          <span className={onSale ? "price price-sale" : "price"}>
            {fromPrice ? t("from", { price: formatMnt(price) }) : formatMnt(price)}
          </span>
          {onSale ? (
            <s className="price-old">
              <span className="visually-hidden">{t("oldPrice")} </span>
              {formatMnt(props.compareAtPriceMnt!)}
            </s>
          ) : null}
        </p>
        {props.rating}
      </div>

      {colors.length > 0 ? (
        <fieldset className="option-group">
          <legend className="option-legend">
            {t("color")}: <strong>{colors.find((c) => c.key === color)?.name ?? "—"}</strong>
          </legend>
          <div className="swatch-row">
            {colors.map((c) => (
              <label key={c.key} className="swatch-hit" title={c.name} data-soldout={c.soldOut ? "" : undefined}>
                <input
                  type="radio"
                  name="color"
                  value={c.key}
                  checked={color === c.key}
                  onChange={() => setColor(c.key)}
                />
                <span className="swatch" style={{ background: c.hex }} aria-hidden="true" />
                <span className="visually-hidden">{c.soldOut ? t("colorSoldOut", { color: c.name }) : c.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {sizes.length > 1 ? (
        <fieldset className="option-group">
          <div className="option-head">
            <legend className="option-legend">
              {t("size")}
              {size ? (
                <>
                  : <strong>{variants.find((v) => v.size === size)?.sizeLabel ?? size}</strong>
                </>
              ) : null}
            </legend>
            {props.sizeGuide ? (
              <button type="button" className="link-stitch size-guide-link" data-size-guide-open="">
                <Ruler size={16} weight="light" aria-hidden="true" />
                {t("sizeGuide")}
              </button>
            ) : null}
          </div>
          <div className="size-row" ref={sizeGroup}>
            {sizes.map((s) => {
              const state = sizeState(s);
              if (state === "none") return null;
              const label = variants.find((v) => v.size === s)?.sizeLabel ?? s;
              return (
                <label key={s} className="chip-check size-chip" data-out={state === "out" ? "" : undefined}>
                  <input type="radio" name="size" value={s} checked={size === s} onChange={() => setSize(s)} />
                  <span>
                    {label}
                    {state === "out" ? <span className="visually-hidden"> — {t("soldOut")}</span> : null}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      {amounts.length > 0 ? (
        <fieldset className="option-group">
          <legend className="option-legend">{t("amount")}</legend>
          <div className="size-row">
            {amounts.map((v) => (
              <label key={v.id} className="chip-check">
                <input
                  type="radio"
                  name="amount"
                  value={v.id}
                  checked={amountId === v.id}
                  onChange={() => setAmountId(v.id)}
                />
                <span>{v.amountLabel}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {stockLine()}

      <div className="buy-row" id="buy-row" ref={buyRow}>
        <div className="stepper" role="group" aria-label={t("qty")}>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("decrease")}
            disabled={qty <= 1}
            onClick={() => setQty((q) => Math.max(1, q - 1))}
          >
            <Minus size={16} weight="light" aria-hidden="true" />
          </button>
          <output className="stepper-value" aria-live="polite">
            {qty}
          </output>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("increase")}
            disabled={qty >= maxQty}
            onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
          >
            <Plus size={16} weight="light" aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          className="btn btn-ink buy-add"
          onClick={add}
          disabled={soldOut || adding}
          data-loading={adding ? "true" : undefined}
          aria-describedby={error ? "buy-error" : undefined}
        >
          {soldOut ? t("soldOut") : adding ? t("adding") : needsSize ? t("chooseFirst") : t("add")}
        </button>
      </div>
      {error ? (
        <p id="buy-error" className="field-msg" role="alert">
          {error}
        </p>
      ) : null}

      {props.isGiftCard ? (
        <p className="delivery-estimate t-small">{t("giftDelivery")}</p>
      ) : (
        <div className="delivery-estimate">
          <div className="delivery-row">
            <label htmlFor="delivery-area" className="delivery-label">
              {t("delivery")}
            </label>
            <select
              id="delivery-area"
              className="select select-sm"
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
            >
              {props.delivery.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
            <p className="delivery-result" aria-live="polite">
              {deliveryText}
            </p>
          </div>
          {deliveryNotes.length > 0 ? <p className="t-small lab-muted">{deliveryNotes.join(" · ")}</p> : null}
        </div>
      )}

      <div className="stylist">
        <button
          type="button"
          className="btn btn-ghost stylist-btn"
          onClick={() => openVoicollo()}
          data-voicollo-open=""
        >
          <ChatCircleText size={20} weight="light" aria-hidden="true" />
          {t("stylist")}
        </button>
        <p className="t-small lab-muted">{t("stylistNote")}</p>
      </div>

      <div
        className="sticky-buy lane-safe"
        data-visible={showSticky && !soldOut ? "" : undefined}
        aria-hidden={showSticky && !soldOut ? undefined : true}
      >
        <span className="price">{formatMnt(price * qty)}</span>
        <button
          type="button"
          className="btn btn-ink"
          onClick={add}
          disabled={soldOut || adding}
          tabIndex={showSticky ? undefined : -1}
        >
          {needsSize ? t("chooseFirst") : t("add")}
        </button>
      </div>
    </div>
  );
}
