"use client";

import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useCart } from "@/components/cart/CartContext";
import { PromoField } from "@/components/cart/PromoField";
import { deliveryFeeFor, type AreaRule, type DeliveryRules } from "@/lib/delivery/quote";
import { deliveryWhen } from "@/lib/delivery/when";
import { formatMnt } from "@/lib/i18n/format";

/*
 * /checkout (docs/02 §10.5): one 640 px column of four stitched steps — Мэдээлэл,
 * Хүргэлт, Төлбөр, Баталгаажуулах — beside the order summary. It is a single form:
 * without JavaScript every step shows at once and the form posts as it is; with
 * JavaScript one step shows at a time (CSS keys off `html.js`, so nothing jumps).
 * The server checks everything again (lib/checkout/place-order.ts).
 */

type Area = AreaRule & { label: string };
type SavedAddress = {
  id: number;
  label: string | null;
  areaId: string;
  areaLabel: string;
  khoroo: string | null;
  building: string;
  door: string | null;
  note: string | null;
  isDefault: boolean;
};
type Method = "qpay" | "card" | "transfer" | "cod";
type Errors = Record<string, string>;

const STEPS = ["contact", "delivery", "payment", "review"] as const;
const METHODS: Method[] = ["qpay", "card", "transfer", "cod"];

export type CheckoutFormProps = {
  locale: "mn" | "en";
  customer: { name: string; phone: string; email: string } | null;
  addresses: SavedAddress[];
  areas: Area[];
  rules: DeliveryRules;
  closed: string[];
  digitalOnly: boolean;
  loginHref: string;
  termsHref: string;
  initialErrors: Errors;
  fieldStep: Record<string, number>;
};

export function CheckoutForm(props: CheckoutFormProps) {
  const { customer, addresses, areas, digitalOnly } = props;
  const t = useTranslations("checkout");
  const tp = useTranslations("product");
  const cart = useCart();
  const courierAreas = areas.filter((a) => a.type !== "pickup");
  const pickups = areas.filter((a) => a.type === "pickup");
  const defaultAddress = addresses.find((a) => a.isDefault) ?? addresses[0];

  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [errors, setErrors] = useState<Errors>(props.initialErrors);
  const [busy, setBusy] = useState(false);
  const [v, setV] = useState({
    name: customer?.name ?? "",
    phone: customer?.phone ?? "",
    email: customer?.email ?? "",
    createAccount: false,
    password: "",
    deliveryType: "delivery" as "delivery" | "pickup",
    addressId: defaultAddress ? String(defaultAddress.id) : "new",
    areaId: courierAreas[0]?.id ?? "",
    pickupId: pickups[0]?.id ?? "",
    khoroo: "",
    building: "",
    door: "",
    note: "",
    payment: "qpay" as Method,
    orderNote: "",
  });
  const set = <K extends keyof typeof v>(key: K, value: (typeof v)[K]) => setV((old) => ({ ...old, [key]: value }));
  const formRef = useRef<HTMLFormElement>(null);
  const headings = useRef<(HTMLHeadingElement | null)[]>([]);
  const [moved, setMoved] = useState(false);

  // Each step change moves focus to the step's heading, so screen readers hear where they are.
  useEffect(() => {
    if (moved) headings.current[step]?.focus();
  }, [step, moved]);

  const saved =
    v.deliveryType === "delivery" && v.addressId !== "new"
      ? addresses.find((a) => String(a.id) === v.addressId)
      : undefined;
  const area =
    v.deliveryType === "pickup"
      ? pickups.find((a) => a.id === v.pickupId)
      : areas.find((a) => a.id === (saved ? saved.areaId : v.areaId));
  const codAllowed = v.deliveryType === "delivery" && Boolean(area?.cashOnDelivery) && !digitalOnly;
  const freeDelivery = Boolean(cart.promo?.ok && cart.promo.freeDelivery);
  const fee = area ? deliveryFeeFor(area, cart.valueMnt, { freeDelivery, digitalOnly }) : 0;
  const total = cart.valueMnt + fee;
  const when = area ? deliveryWhen(area, props.rules, props.closed, (key, values) => tp(key, values)) : "";

  function validate(which: number): Errors {
    const e: Errors = {};
    if (which === 0) {
      if (v.name.trim().length < 2) e.name = v.name.trim() ? "too_short" : "required";
      const digits = v.phone.replace(/\D/g, "").replace(/^976(?=\d{8}$)/, "");
      if (!/^\d{8}$/.test(digits)) e.phone = v.phone.trim() ? "invalid" : "required";
      if (v.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = "invalid";
      if (digitalOnly && !v.email.trim()) e.email = "required_for_gift";
      if (!customer && v.createAccount) {
        if (v.password.length < 8) e.password = "too_short";
        else if (!/\p{L}/u.test(v.password) || !/\d/.test(v.password)) e.password = "needs_letter_and_digit";
      }
    }
    if (which === 1) {
      if (v.deliveryType === "pickup" && !v.pickupId) e.pickupId = "required";
      if (v.deliveryType === "delivery" && v.addressId === "new") {
        if (!v.areaId) e.areaId = "required";
        if (!digitalOnly && v.building.trim().length < 3) e.building = v.building.trim() ? "too_short" : "required";
      }
    }
    if (which === 2 && v.payment === "cod" && !codAllowed) e.payment = "cod_unavailable";
    return e;
  }

  /** Focus the first field marked invalid, in reading order (or the alert for form errors). */
  function focusFirst(e: Errors) {
    requestAnimationFrame(() => {
      const form = formRef.current;
      const fieldErrors = Object.keys(e).some((k) => k !== "form" && k !== "promo");
      const target = fieldErrors
        ? (form?.querySelector<HTMLElement>('.checkout-step[data-active] [aria-invalid="true"]') ??
          form?.querySelector<HTMLElement>('[aria-invalid="true"]'))
        : document.querySelector<HTMLElement>(".checkout .form-alert");
      target?.focus();
    });
  }

  function go(to: number) {
    setMoved(true);
    setStep(to);
    setReached((r) => Math.max(r, to));
  }

  function next() {
    const e = validate(step);
    setErrors(e);
    if (Object.keys(e).length > 0) return focusFirst(e);
    go(step + 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    for (let s = 0; s < 3; s++) {
      const e = validate(s);
      if (Object.keys(e).length > 0) {
        setErrors(e);
        go(s);
        return focusFirst(e);
      }
    }
    setBusy(true);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        body: new FormData(event.currentTarget),
        headers: { Accept: "application/json" },
      });
      const body = (await response.json().catch(() => null)) as
        { ok: true; next: string } | { ok: false; errors: Errors } | null;
      if (body?.ok) {
        window.location.assign(body.next);
        return;
      }
      const e = body && !body.ok ? body.errors : { form: "unknown" };
      setErrors(e);
      const first = Object.keys(e).find((k) => k in props.fieldStep);
      go(first ? props.fieldStep[first]! : 3);
      focusFirst(e);
    } catch {
      setErrors({ form: "network" });
    }
    setBusy(false);
  }

  const msg = (field: string, code: string) =>
    t.has(`errors.${field}_${code}`)
      ? t(`errors.${field}_${code}`)
      : t.has(`errors.${code}`)
        ? t(`errors.${code}`)
        : t("errors.unknown");

  const field = (
    name: keyof typeof v,
    label: string,
    extra: {
      type?: string;
      autoComplete?: string;
      inputMode?: "tel" | "email" | "text";
      hint?: string;
      required?: boolean;
    } = {},
  ) => {
    const id = `co-${name}`;
    const code = errors[name];
    const described = [extra.hint ? `${id}-hint` : null, code ? `${id}-error` : null].filter(Boolean).join(" ");
    return (
      <div className="field">
        <label htmlFor={id}>
          {label}
          {extra.required ? <span aria-hidden="true"> *</span> : null}
        </label>
        <input
          id={id}
          name={name}
          className="input"
          type={extra.type ?? "text"}
          autoComplete={extra.autoComplete}
          inputMode={extra.inputMode}
          required={extra.required}
          value={String(v[name])}
          onChange={(e) => set(name, e.target.value as never)}
          aria-invalid={code ? true : undefined}
          aria-describedby={described || undefined}
        />
        {extra.hint ? (
          <p id={`${id}-hint`} className="field-hint">
            {extra.hint}
          </p>
        ) : null}
        {code ? (
          <p id={`${id}-error`} className="field-msg">
            {msg(name, code)}
          </p>
        ) : null}
      </div>
    );
  };

  const stepError = (keys: string[]) =>
    keys.map((k) => (errors[k] ? <ErrorLine key={k} text={msg(k, errors[k]!)} /> : null));
  const listed = Object.entries(errors).filter(([k]) => k !== "form");

  return (
    <div className="checkout">
      <div className="checkout-main">
        <ol className="progress-steps" aria-label={t("stepsLabel")} data-step={step}>
          {STEPS.map((s, i) => (
            <li
              key={s}
              className="progress-step"
              data-done={i < step ? "" : undefined}
              aria-current={i === step ? "step" : undefined}
            >
              {i <= reached && i !== step ? (
                <button type="button" className="progress-node" onClick={() => go(i)}>
                  <span className="progress-dot" aria-hidden="true" />
                  {t(`steps.${s}`)}
                </button>
              ) : (
                <span className="progress-node">
                  <span className="progress-dot" aria-hidden="true" />
                  {t(`steps.${s}`)}
                </span>
              )}
            </li>
          ))}
        </ol>

        {errors.form || listed.length > 0 ? (
          <div className="form-alert" role="alert" tabIndex={-1}>
            <p>{errors.form ? msg("form", errors.form) : t("errors.summary")}</p>
            {listed.length > 0 ? (
              <ul>
                {listed.map(([k, code]) => (
                  <li key={k}>{msg(k, code)}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <form
          ref={formRef}
          action="/api/checkout"
          method="post"
          onSubmit={submit}
          noValidate
          className="checkout-form"
          aria-busy={busy || undefined}
        >
          {/* 1 · Мэдээлэл */}
          <section className="checkout-step" data-active={step === 0 ? "" : undefined} aria-labelledby="co-h-0">
            <h2 id="co-h-0" className="t-h3" tabIndex={-1} ref={(el) => void (headings.current[0] = el)}>
              {t("steps.contact")}
            </h2>
            {customer ? null : (
              <p className="t-small">
                {t("haveAccount")}{" "}
                <Link href={props.loginHref} className="link">
                  {t("logIn")}
                </Link>
              </p>
            )}
            {field("phone", t("fields.phone"), {
              type: "tel",
              autoComplete: "tel-national",
              inputMode: "tel",
              hint: t("fields.phoneHint"),
              required: true,
            })}
            {field("name", t("fields.name"), { autoComplete: "name", required: true })}
            {field("email", digitalOnly ? t("fields.emailForGift") : t("fields.email"), {
              type: "email",
              autoComplete: "email",
              inputMode: "email",
              required: digitalOnly,
            })}
            {customer ? null : (
              <>
                <label className="check">
                  <input
                    type="checkbox"
                    name="createAccount"
                    checked={v.createAccount}
                    onChange={(e) => set("createAccount", e.target.checked)}
                  />
                  <span>{t("fields.createAccount")}</span>
                </label>
                <div data-shown={v.createAccount}>
                  {field("password", t("fields.password"), {
                    type: "password",
                    autoComplete: "new-password",
                    hint: t("fields.passwordHint"),
                  })}
                </div>
              </>
            )}
            <div className="step-nav">
              <button type="button" className="btn btn-ink" onClick={next}>
                {t("continue")}
              </button>
            </div>
          </section>

          {/* 2 · Хүргэлт */}
          <section className="checkout-step" data-active={step === 1 ? "" : undefined} aria-labelledby="co-h-1">
            <h2 id="co-h-1" className="t-h3" tabIndex={-1} ref={(el) => void (headings.current[1] = el)}>
              {t("steps.delivery")}
            </h2>
            {digitalOnly ? <p className="notice">{t("delivery.giftNote")}</p> : null}
            <fieldset className="choice-row">
              <legend className="visually-hidden">{t("delivery.how")}</legend>
              {(["delivery", "pickup"] as const).map((type) => (
                <label key={type} className="choice" data-checked={v.deliveryType === type ? "" : undefined}>
                  <input
                    type="radio"
                    name="deliveryType"
                    value={type}
                    checked={v.deliveryType === type}
                    onChange={() => set("deliveryType", type)}
                  />
                  <span>{t(`delivery.${type}`)}</span>
                </label>
              ))}
            </fieldset>

            <fieldset className="option-list" data-shown={v.deliveryType === "pickup"}>
              <legend className="label">{t("delivery.pickupFrom")}</legend>
              {pickups.map((p) => (
                <label key={p.id} className="option-card" data-checked={v.pickupId === p.id ? "" : undefined}>
                  <input
                    type="radio"
                    name="pickupId"
                    value={p.id}
                    checked={v.pickupId === p.id}
                    onChange={() => set("pickupId", p.id)}
                  />
                  <span>
                    <span className="option-title">{p.label}</span>
                  </span>
                </label>
              ))}
              {stepError(["pickupId"])}
            </fieldset>
            <div data-shown={v.deliveryType === "delivery"}>
              {addresses.length > 0 ? (
                <fieldset className="option-list">
                  <legend className="label">{t("delivery.savedAddresses")}</legend>
                  {addresses.map((a) => (
                    <label
                      key={a.id}
                      className="option-card"
                      data-checked={v.addressId === String(a.id) ? "" : undefined}
                    >
                      <input
                        type="radio"
                        name="addressId"
                        value={a.id}
                        checked={v.addressId === String(a.id)}
                        onChange={() => set("addressId", String(a.id))}
                      />
                      <span>
                        <span className="option-title">{a.label || t("delivery.address")}</span>
                        <span className="option-note">
                          {[
                            a.areaLabel,
                            a.khoroo ? t("delivery.khorooShort", { khoroo: a.khoroo }) : null,
                            a.building,
                            a.door,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      </span>
                    </label>
                  ))}
                  <label className="option-card" data-checked={v.addressId === "new" ? "" : undefined}>
                    <input
                      type="radio"
                      name="addressId"
                      value="new"
                      checked={v.addressId === "new"}
                      onChange={() => set("addressId", "new")}
                    />
                    <span className="option-title">{t("delivery.newAddress")}</span>
                  </label>
                </fieldset>
              ) : (
                <input type="hidden" name="addressId" value="new" />
              )}
              <div className="address-fields" data-shown={v.addressId === "new"}>
                <div className="field">
                  <label htmlFor="co-areaId">{t("delivery.area")}</label>
                  <select
                    id="co-areaId"
                    name="areaId"
                    className="select"
                    value={v.areaId}
                    onChange={(e) => set("areaId", e.target.value)}
                    aria-invalid={errors.areaId ? true : undefined}
                  >
                    {courierAreas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>
                {digitalOnly ? null : (
                  <>
                    {field("khoroo", t("delivery.khoroo"))}
                    {field("building", t("delivery.building"), {
                      autoComplete: "street-address",
                      hint: t("delivery.buildingHint"),
                      required: true,
                    })}
                    {field("door", t("delivery.door"))}
                    {field("note", t("delivery.note"), { hint: t("delivery.noteHint") })}
                  </>
                )}
              </div>
            </div>
            {area ? (
              <p className="delivery-quote" aria-live="polite">
                {v.deliveryType === "pickup"
                  ? tp("pickup", { when })
                  : tp("deliver", { fee: fee === 0 ? tp("free") : formatMnt(fee), when })}
              </p>
            ) : null}
            <div className="step-nav">
              <button type="button" className="btn btn-line" onClick={() => go(0)}>
                {t("back")}
              </button>
              <button type="button" className="btn btn-ink" onClick={next}>
                {t("continue")}
              </button>
            </div>
          </section>

          {/* 3 · Төлбөр */}
          <section className="checkout-step" data-active={step === 2 ? "" : undefined} aria-labelledby="co-h-2">
            <h2 id="co-h-2" className="t-h3" tabIndex={-1} ref={(el) => void (headings.current[2] = el)}>
              {t("steps.payment")}
            </h2>
            <fieldset
              className="option-list payment-options"
              aria-describedby={errors.payment ? "co-payment-error" : undefined}
            >
              <legend className="visually-hidden">{t("payment.how")}</legend>
              {METHODS.map((m) => {
                const disabled = m === "cod" && !codAllowed;
                return (
                  <label
                    key={m}
                    className="option-card"
                    data-checked={v.payment === m ? "" : undefined}
                    data-disabled={disabled ? "" : undefined}
                  >
                    <input
                      type="radio"
                      name="payment"
                      value={m}
                      checked={v.payment === m}
                      disabled={disabled}
                      onChange={() => set("payment", m)}
                    />
                    <span>
                      <span className="option-title">{t(`payment.${m}`)}</span>
                      <span className="option-note">
                        {disabled ? t("payment.codUnavailable") : t(`payment.${m}Note`)}
                      </span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
            {errors.payment ? (
              <p id="co-payment-error" className="field-msg">
                {msg("payment", errors.payment)}
              </p>
            ) : null}
            <div className="step-nav">
              <button type="button" className="btn btn-line" onClick={() => go(1)}>
                {t("back")}
              </button>
              <button type="button" className="btn btn-ink" onClick={next}>
                {t("continue")}
              </button>
            </div>
          </section>

          {/* 4 · Баталгаажуулах */}
          <section className="checkout-step" data-active={step === 3 ? "" : undefined} aria-labelledby="co-h-3">
            <h2 id="co-h-3" className="t-h3" tabIndex={-1} ref={(el) => void (headings.current[3] = el)}>
              {t("steps.review")}
            </h2>
            <dl className="review-list">
              <div>
                <dt>{t("review.contact")}</dt>
                <dd>{[v.name, v.phone, v.email].filter((x) => x.trim()).join(" · ")}</dd>
              </div>
              <div>
                <dt>{t("review.delivery")}</dt>
                <dd>
                  {v.deliveryType === "pickup"
                    ? `${t("delivery.pickup")} · ${area?.label ?? ""}`
                    : saved
                      ? [saved.areaLabel, saved.building, saved.door].filter(Boolean).join(", ")
                      : [
                          area?.label,
                          v.khoroo ? t("delivery.khorooShort", { khoroo: v.khoroo }) : null,
                          v.building,
                          v.door,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                </dd>
              </div>
              <div>
                <dt>{t("review.payment")}</dt>
                <dd>{t(`payment.${v.payment}`)}</dd>
              </div>
            </dl>
            <div className="field">
              <label htmlFor="co-orderNote">{t("review.note")}</label>
              <textarea
                id="co-orderNote"
                name="orderNote"
                className="textarea"
                value={v.orderNote}
                onChange={(e) => set("orderNote", e.target.value)}
                maxLength={500}
              />
            </div>
            <p className="t-small lab-muted">
              {t("review.terms")}{" "}
              <Link href={props.termsHref} className="link">
                {t("review.termsLink")}
              </Link>
            </p>
            <div className="step-nav step-nav-final">
              <button type="button" className="btn btn-line" onClick={() => go(2)}>
                {t("back")}
              </button>
              <button type="submit" className="btn btn-ink" disabled={busy} data-loading={busy || undefined}>
                {t("place", { total: formatMnt(total) })}
              </button>
            </div>
          </section>
        </form>
      </div>

      <aside className="checkout-summary" aria-labelledby="co-summary">
        <h2 id="co-summary" className="t-h3">
          {t("summary.title", { count: cart.count })}
        </h2>
        <ul className="summary-lines">
          {cart.lines.map((line) => (
            <li key={line.id} className="summary-line">
              <div className="summary-img">
                {line.image ? <Image src={line.image} alt="" fill sizes="64px" className="cart-line-img" /> : null}
                <span className="summary-qty" aria-hidden="true">
                  {line.qty}
                </span>
              </div>
              <div className="summary-text">
                <p className="summary-name">{line.name}</p>
                <p className="t-small lab-muted">
                  {[line.options, t("summary.qty", { qty: line.qty })].filter(Boolean).join(" · ")}
                </p>
              </div>
              <p className="summary-price">{formatMnt(line.lineTotalMnt)}</p>
            </li>
          ))}
        </ul>
        <PromoField id="promo-checkout" />
        {errors.promo ? (
          <p className="field-msg" role="alert">
            {msg("promo", errors.promo)}
          </p>
        ) : null}
        <dl className="cart-totals" aria-live="polite">
          <div>
            <dt>{t("summary.subtotal")}</dt>
            <dd>{formatMnt(cart.subtotalMnt)}</dd>
          </div>
          {cart.discountMnt > 0 ? (
            <div>
              <dt>{t("summary.discount")}</dt>
              <dd>{formatMnt(-cart.discountMnt)}</dd>
            </div>
          ) : null}
          <div>
            <dt>{t("summary.delivery")}</dt>
            <dd>{fee === 0 ? t("summary.free") : formatMnt(fee)}</dd>
          </div>
          <div className="cart-total">
            <dt>{t("summary.total")}</dt>
            <dd data-testid="checkout-total">{formatMnt(total)}</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}

function ErrorLine({ text }: { text: string }) {
  return <p className="field-msg">{text}</p>;
}
