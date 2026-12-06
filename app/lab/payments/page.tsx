import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { getDb } from "@/lib/db/client";
import { orders, payments } from "@/lib/db/schema";
import { formatDateTime, formatMnt, formatPhone } from "@/lib/i18n/format";
import { failureReason, ONLINE_METHODS, paymentStage } from "@/lib/payments/cards";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("lab.payments");
  return { title: t("title") };
}

/**
 * /lab/payments — the shop's side of the mock gateway: waiting QPay codes, bank
 * transfers (with their receipts) and cards the bank holds, each with «Төлсөн
 * болгох» and «Амжилтгүй болгох»; below, what was settled lately.
 */
export default async function LabPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [t, tPay, tStatus, params] = await Promise.all([
    getTranslations("lab.payments"),
    getTranslations("pay"),
    getTranslations("order.paymentStatus"),
    searchParams,
  ]);
  const db = getDb();
  const columns = {
    id: payments.id,
    method: payments.method,
    status: payments.status,
    amount: payments.amount,
    meta: payments.meta,
    cardLast4: payments.cardLast4,
    receiptPath: payments.receiptPath,
    failureReason: payments.failureReason,
    updatedAt: payments.updatedAt,
    createdAt: payments.createdAt,
    number: orders.number,
    name: orders.contactName,
    phone: orders.contactPhone,
    deadline: orders.paymentDeadline,
  };
  const online = inArray(payments.method, [...ONLINE_METHODS]);
  const [waiting, settled] = await Promise.all([
    db
      .select(columns)
      .from(payments)
      .innerJoin(orders, eq(orders.id, payments.orderId))
      .where(and(eq(payments.status, "pending"), online, eq(orders.status, "awaiting_payment")))
      .orderBy(desc(payments.id))
      .limit(50)
      .all(),
    db
      .select(columns)
      .from(payments)
      .innerJoin(orders, eq(orders.id, payments.orderId))
      .where(and(ne(payments.status, "pending"), online))
      .orderBy(desc(payments.updatedAt))
      .limit(15)
      .all(),
  ]);
  const now = Date.now();
  const done = params.done === "paid" || params.done === "failed" || params.done === "stale" ? params.done : null;

  return (
    <LabShell active="payments">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        <p className="lab-muted prose-tal">{t("body")}</p>
        {done ? (
          <p className="lab-flash" role="status">
            {t(`done.${done}`, { id: params.id ?? "?" })}
          </p>
        ) : null}
      </header>

      <section className="lab-section" aria-labelledby="waiting-title">
        <h2 id="waiting-title" className="t-h3">
          {t("pending")}
        </h2>
        {waiting.length === 0 ? (
          <p className="lab-muted">{t("empty")}</p>
        ) : (
          <ul className="lab-pay-list">
            {waiting.map((p) => {
              const stage = paymentStage(p);
              const expired = p.method === "qpay" && p.deadline !== null && p.deadline.getTime() <= now;
              return (
                <li key={p.id} className="lab-pay" data-method={p.method} data-stage={stage} data-number={p.number}>
                  <div className="lab-pay-main">
                    <p className="lab-pay-title">
                      <span className="t-code">{p.number}</span> · {tPay(`method.${p.method}`)}
                      {p.cardLast4 ? <span className="t-code"> •••• {p.cardLast4}</span> : null} ·{" "}
                      <strong>{formatMnt(p.amount)}</strong>
                    </p>
                    <p className="outbox-meta">
                      {p.name} · {formatPhone(p.phone)} · <span className="t-code">#{p.id}</span> ·{" "}
                      {formatDateTime(p.createdAt)}
                    </p>
                    <p className="lab-pay-stage">
                      <span className="lab-light" data-tone={stage === "fresh" ? "idle" : "warn"} aria-hidden="true" />
                      {t(`stage.${stage}`)}
                      {p.deadline ? (
                        <span className="lab-muted">
                          {" "}
                          · {expired ? t("expired") : t("until", { date: formatDateTime(p.deadline) })}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="lab-pay-actions">
                    {p.receiptPath ? (
                      <a
                        href={`/api/lab/receipts/${p.id}`}
                        className="btn btn-sm btn-quiet"
                        target="_blank"
                        rel="noopener"
                      >
                        {t("receipt")}
                      </a>
                    ) : null}
                    <form action={`/api/lab/payments/${p.id}`} method="post">
                      <input type="hidden" name="action" value="failed" />
                      <button type="submit" className="btn btn-sm btn-line">
                        {tPay("labFailed")}
                        <span className="visually-hidden"> {p.number}</span>
                      </button>
                    </form>
                    <form action={`/api/lab/payments/${p.id}`} method="post">
                      <input type="hidden" name="action" value="paid" />
                      <button type="submit" className="btn btn-sm btn-ink">
                        {tPay("labPaid")}
                        <span className="visually-hidden"> {p.number}</span>
                      </button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="lab-section" aria-labelledby="settled-title">
        <h2 id="settled-title" className="t-h3">
          {t("recent")}
        </h2>
        {settled.length === 0 ? (
          <p className="lab-muted">{t("none")}</p>
        ) : (
          <ul className="outbox-list">
            {settled.map((p) => (
              <li key={p.id} className="outbox-item lab-settled" data-status={p.status}>
                <p className="outbox-meta">
                  <span className="t-code">{formatDateTime(p.updatedAt)}</span> ·{" "}
                  <span className="t-code">#{p.id}</span>
                </p>
                <p>
                  <span className="t-code">{p.number}</span> · {tPay(`method.${p.method}`)} · {formatMnt(p.amount)} ·{" "}
                  <strong>{tStatus(p.status)}</strong>
                  {p.status === "failed" ? (
                    <span className="lab-muted">
                      {" "}
                      ·{" "}
                      {p.failureReason === "replaced"
                        ? t("replaced")
                        : tPay(`reason.${failureReason(p.failureReason)}`)}
                    </span>
                  ) : null}
                  {p.receiptPath ? (
                    <>
                      {" "}
                      ·{" "}
                      <a href={`/api/lab/receipts/${p.id}`} className="link" target="_blank" rel="noopener">
                        {t("receipt")}
                      </a>
                    </>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </LabShell>
  );
}
