import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import QRCode from "qrcode";
import type { ReactNode } from "react";
import { CopyButton } from "@/components/checkout/CopyButton";
import { PayWatch } from "@/components/checkout/PayWatch";
import { TestCardFill } from "@/components/checkout/TestCardFill";
import { AuthField, AuthForm, FileField, SubmitButton } from "@/components/forms/AuthForm";
import { Stitch } from "@/components/ornaments/Stitch";
import { orderByNumber } from "@/lib/account/orders";
import { hasLabAccess } from "@/lib/auth/lab-access";
import { currentCustomer } from "@/lib/auth/session";
import { canViewOrder, ORDER_NUMBER } from "@/lib/checkout/access";
import { errorsFromParams } from "@/lib/http/form";
import { toLocale } from "@/lib/i18n/config";
import { formatDateTime, formatMnt } from "@/lib/i18n/format";
import { formMessages } from "@/lib/i18n/form-messages";
import { localeHref } from "@/lib/i18n/href";
import {
  failureReason,
  groupDigits,
  isOnlineMethod,
  ONLINE_METHODS,
  payState,
  TEST_CARDS,
  type OnlineMethod,
} from "@/lib/payments/cards";
import { NOINDEX } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string; number: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "pay" });
  return { title: t("title"), other: NOINDEX };
}

const ACCOUNT = "5000 123 456";

/**
 * /checkout/pay/[number] — the mock gateway (docs/02 §10.6): QPay with a QR code and a
 * countdown, a card with 3-D Secure, or a bank transfer with a receipt; any of them
 * can be swapped for another («Өөр аргаар төлөх»). Every action is a plain form, so
 * paying works without JavaScript too.
 */
export default async function PayPage({ params, searchParams }: Props) {
  const { locale: raw, number: rawNumber } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const number = decodeURIComponent(rawNumber);
  if (!ORDER_NUMBER.test(number)) notFound();
  const [detail, customer] = await Promise.all([orderByNumber(number), currentCustomer()]);
  if (!detail || !(await canViewOrder(detail.order, customer?.id ?? null))) notFound();
  const { order, lines } = detail;
  const payment = detail.payments.at(-1);
  const state = payState(order, payment);
  const resultPage = localeHref(`/checkout/result/${number}`, locale);
  if (state === "paid" || state === "cod" || state === "closed" || !isOnlineMethod(order.paymentMethod)) {
    redirect(resultPage);
  }
  const method: OnlineMethod = order.paymentMethod;

  const [t, messages, lab, query] = await Promise.all([
    getTranslations("pay"),
    formMessages("pay"),
    hasLabAccess(),
    searchParams,
  ]);
  const payPage = localeHref(`/checkout/pay/${number}`, locale);
  const api = `/api/pay/${number}`;
  const { form: formError, ...fieldErrors } = errorsFromParams(query);
  const total = formatMnt(order.total);
  const expiresInMs = order.paymentDeadline ? order.paymentDeadline.getTime() - Date.now() : null;
  const pending = payment?.status === "pending";
  const watch = {
    statusUrl: `${api}/status`,
    initial: state,
    checkHref: payPage,
    labels: { check: t("check"), checking: t("checking"), notYet: t("notYet"), error: t("watchError") },
  };

  let panel: ReactNode;
  if (method === "qpay") {
    const expired = state === "failed" || expiresInMs === null || expiresInMs <= 0;
    const svg = expired
      ? ""
      : await QRCode.toString(`QPAY-MOCK|${number}|${order.total}|${payment?.id ?? 0}`, {
          type: "svg",
          errorCorrectionLevel: "M",
          margin: 0,
          color: { dark: "#1b1a17", light: "#ffffff" },
        });
    panel = (
      <>
        <h2 id="pay-panel-title" className="t-h2">
          {t("qpay.title")}
        </h2>
        {expired ? (
          <>
            {state === "failed" ? null : <p className="notice">{t("qpay.expired")}</p>}
            <form action={`${api}/method`} method="post">
              <input type="hidden" name="method" value="qpay" />
              <button type="submit" className="btn btn-ink">
                {t("qpay.renew")}
              </button>
            </form>
          </>
        ) : (
          <div className="qpay">
            <div
              className="qpay-code"
              role="img"
              aria-label={t("qpay.qrLabel", { number, total })}
              // The library draws the code from our own payload: only path data.
              dangerouslySetInnerHTML={{ __html: svg }}
            />
            <div className="qpay-side">
              <p>{t("qpay.scan")}</p>
              <PayWatch
                {...watch}
                go={resultPage}
                expiresInMs={expiresInMs}
                labels={{ ...watch.labels, timeLeft: t("qpay.timeLeft") }}
              />
              <p className="t-small">
                <span className="lab-muted">{t("qpay.apps")}:</span> {t("qpay.appList")}
              </p>
            </div>
          </div>
        )}
      </>
    );
  } else if (method === "card" && state === "otp") {
    panel = (
      <>
        <h2 id="pay-panel-title" className="t-h2">
          {t("card.otpTitle")}
        </h2>
        <p className="pay-lead">{t("card.otpLead", { last4: payment?.cardLast4 ?? "" })}</p>
        <AuthForm action={`${api}/otp`} className="pay-form otp-form" errors={fieldErrors} messages={messages}>
          <AuthField name="otp" label={t("card.otp")} inputMode="numeric" autoComplete="one-time-code" required />
          <SubmitButton>{t("card.otpSubmit")}</SubmitButton>
        </AuthForm>
        <form action={`${api}/method`} method="post" className="pay-aside-form">
          <input type="hidden" name="method" value="card" />
          <button type="submit" className="btn btn-sm btn-quiet">
            {t("card.otpCancel")}
          </button>
        </form>
      </>
    );
  } else if (method === "card" && state === "bank") {
    panel = (
      <>
        <h2 id="pay-panel-title" className="t-h2">
          {t("card.bankTitle")}
        </h2>
        <p className="pay-lead">{t("card.bankBody", { last4: payment?.cardLast4 ?? "" })}</p>
        <PayWatch {...watch} go={resultPage} />
      </>
    );
  } else if (method === "card") {
    panel = (
      <>
        <h2 id="pay-panel-title" className="t-h2">
          {t("card.title")}
        </h2>
        <AuthForm action={`${api}/card`} className="pay-form card-form" errors={fieldErrors} messages={messages}>
          <AuthField name="cardNumber" label={t("card.number")} inputMode="numeric" autoComplete="cc-number" required />
          <div className="field-pair">
            <AuthField
              name="expiry"
              label={t("card.expiry")}
              hint={t("card.expiryHint")}
              inputMode="numeric"
              autoComplete="cc-exp"
              required
            />
            <AuthField
              name="cvc"
              label={t("card.cvc")}
              hint={t("card.cvcHint")}
              inputMode="numeric"
              autoComplete="cc-csc"
              required
            />
          </div>
          <SubmitButton>{t("card.submit", { total })}</SubmitButton>
        </AuthForm>
        <section className="test-cards" aria-labelledby="test-cards-title">
          <h3 id="test-cards-title" className="test-cards-title">
            {t("card.testCards")}
          </h3>
          <ul className="test-card-list">
            {Object.entries(TEST_CARDS).map(([digits, outcome]) => (
              <li key={digits} className="test-card" data-outcome={outcome}>
                <span className="test-card-number t-code">{groupDigits(digits)}</span>
                <span className="test-card-outcome">{t(`card.outcome.${outcome}`)}</span>
                <TestCardFill number={digits} shown={groupDigits(digits)} text={t("card.fill")} />
              </li>
            ))}
          </ul>
          <p className="t-small lab-muted">{t("card.testNote")}</p>
        </section>
      </>
    );
  } else {
    const received = state === "receipt" ? (payment?.meta?.receipt as { name?: string } | undefined) : undefined;
    panel = (
      <>
        <h2 id="pay-panel-title" className="t-h2">
          {t("transfer.title")}
        </h2>
        <p className="pay-lead">{t("transfer.lead")}</p>
        <dl className="transfer-details">
          <div>
            <dt>{t("transfer.amount")}</dt>
            <dd>
              <span className="transfer-value">{total}</span>
              <CopyButton
                value={String(order.total)}
                what={t("transfer.amount")}
                copy={t("transfer.copy")}
                copied={t("transfer.copied")}
              />
            </dd>
          </div>
          <div>
            <dt>{t("transfer.reference")}</dt>
            <dd>
              <span className="transfer-value t-code">{number}</span>
              <CopyButton
                value={number}
                what={t("transfer.reference")}
                copy={t("transfer.copy")}
                copied={t("transfer.copied")}
              />
            </dd>
          </div>
          <div>
            <dt>{t("transfer.account")}</dt>
            <dd>
              <span className="transfer-value t-code">{ACCOUNT}</span>
              <CopyButton
                value={ACCOUNT.replace(/\s/g, "")}
                what={t("transfer.account")}
                copy={t("transfer.copy")}
                copied={t("transfer.copied")}
              />
            </dd>
          </div>
          <div>
            <dt>{t("transfer.bank")}</dt>
            <dd>{t("transfer.bankName")}</dd>
          </div>
          <div>
            <dt>{t("transfer.holder")}</dt>
            <dd>{t("transfer.holderName")}</dd>
          </div>
          {order.paymentDeadline ? (
            <div>
              <dt>{t("transfer.window")}</dt>
              <dd>{t("transfer.windowValue", { date: formatDateTime(order.paymentDeadline) })}</dd>
            </div>
          ) : null}
        </dl>
        {received ? (
          <div className="pay-received">
            <p className="notice" role="status">
              {t("transfer.received", { file: received.name ?? "" })}
            </p>
            <PayWatch {...watch} go={resultPage} />
          </div>
        ) : null}
        <AuthForm
          action={`${api}/receipt`}
          className="pay-form receipt-form"
          encType="multipart/form-data"
          errors={fieldErrors}
          messages={messages}
        >
          <FileField
            name="receipt"
            label={received ? t("transfer.replace") : t("transfer.receipt")}
            hint={t("transfer.receiptHint")}
            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
          />
          <SubmitButton>{t("transfer.receiptSubmit")}</SubmitButton>
        </AuthForm>
      </>
    );
  }

  return (
    <div className="wrap pay-page">
      <header className="pay-head">
        <p className="eyebrow">{number}</p>
        <h1 className="t-h1">{t("title")}</h1>
        <Stitch />
        <p className="pay-amount">
          <span className="lab-muted">{t("amount")}</span> <strong>{total}</strong>
        </p>
        <p className="t-small lab-muted">{t("lead")}</p>
      </header>

      <div className="checkout pay">
        <div className="checkout-main">
          {state === "failed" ? (
            <p className="form-alert" role="alert">
              {t("lastFailed", { reason: t(`reason.${failureReason(payment?.failureReason)}`) })}
            </p>
          ) : null}
          {formError ? (
            <p className="form-alert" role="alert">
              {messages[`form.${formError}`] ?? messages["form.unknown"]}
            </p>
          ) : null}

          {state === "bank" ? null : (
            <section className="pay-switch" aria-labelledby="pay-switch-title">
              <h2 id="pay-switch-title" className="eyebrow">
                {t("methods")}
              </h2>
              <ul className="pay-methods">
                {ONLINE_METHODS.map((m) => (
                  <li key={m}>
                    {m === method ? (
                      <span className="pay-method" aria-current="true">
                        {t(`method.${m}`)}
                        <span className="visually-hidden"> ({t("current")})</span>
                      </span>
                    ) : (
                      <form action={`${api}/method`} method="post">
                        <input type="hidden" name="method" value={m} />
                        <button type="submit" className="pay-method">
                          {t(`method.${m}`)}
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="pay-panel" aria-labelledby="pay-panel-title" data-method={method} data-state={state}>
            {panel}
          </section>

          {lab && pending && payment && (method !== "card" || state === "bank") ? (
            <div className="pay-lab">
              <p className="ribbon">{t("labBox")}</p>
              <form action={`/api/lab/payments/${payment.id}`} method="post">
                <input type="hidden" name="action" value="paid" />
                <input type="hidden" name="next" value={resultPage} />
                <button type="submit" className="btn btn-sm btn-ink">
                  {t("labPaid")}
                </button>
              </form>
              <form action={`/api/lab/payments/${payment.id}`} method="post">
                <input type="hidden" name="action" value="failed" />
                <input type="hidden" name="next" value={resultPage} />
                <button type="submit" className="btn btn-sm btn-line">
                  {t("labFailed")}
                </button>
              </form>
            </div>
          ) : null}
        </div>

        <aside className="checkout-summary pay-summary" aria-labelledby="pay-summary-title">
          <h2 id="pay-summary-title" className="t-h3">
            {t("summary")}
          </h2>
          <p className="t-small lab-muted">{t("items", { count: lines.reduce((n, l) => n + l.qty, 0) })}</p>
          <ul className="pay-lines">
            {lines.map((line) => (
              <li key={line.id}>
                <span>
                  {locale === "en" ? line.nameEn : line.nameMn}
                  <span className="lab-muted"> × {line.qty}</span>
                </span>
                <span className="pay-line-price">{formatMnt(line.unitPrice * line.qty)}</span>
              </li>
            ))}
          </ul>
          <p className="pay-summary-total">
            <span>{t("amount")}</span>
            <strong>{total}</strong>
          </p>
          {order.paymentDeadline ? (
            <p className="t-small">
              {t("payBy")}: {formatDateTime(order.paymentDeadline)}
            </p>
          ) : null}
          <p className="t-small">
            <Link href={resultPage} className="link">
              {t("details")}
            </Link>
          </p>
        </aside>
      </div>
    </div>
  );
}
