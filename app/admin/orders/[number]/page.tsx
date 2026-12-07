import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AdminShell } from "@/components/admin/AdminShell";
import { orderByNumber } from "@/lib/account/orders";
import { ADMIN_STATUSES } from "@/lib/admin/orders";
import { formatDateTime, formatMnt, formatPhone } from "@/lib/i18n/format";

export async function generateMetadata() {
  const t = await getTranslations("admin");
  return { title: t("nav.orders") };
}

/** /admin/orders/{number} — one site order as the shop sees it (contact included), and its status. */
export default async function AdminOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ number: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const number = decodeURIComponent((await params).number);
  const [t, tStatus, tEvent, query, detail] = await Promise.all([
    getTranslations("admin"),
    getTranslations("order.status"),
    getTranslations("order.event"),
    searchParams,
    orderByNumber(number),
  ]);
  if (!detail) notFound();
  const { order, lines, events, payments, area } = detail;
  return (
    <AdminShell active="orders">
      <header className="lab-head">
        <p>
          <Link href="/admin/orders" className="link-quiet">
            ← {t("orders.title")}
          </Link>
        </p>
        <h1 className="t-h1">{order.number}</h1>
        {query.saved ? (
          <p className="lab-flash" role="status" data-testid="admin-flash">
            {t("order.saved", { released: Number(query.released) || 0 })}
          </p>
        ) : null}
      </header>
      <div className="lab-grid">
        <section className="panel lab-card" aria-labelledby="who-title">
          <h2 id="who-title" className="lab-card-title">
            {t("order.contact")}
          </h2>
          <dl className="lab-dl">
            <dt>{t("orders.customer")}</dt>
            <dd>{order.contactName}</dd>
            <dt>{t("order.phone")}</dt>
            <dd>{formatPhone(order.contactPhone)}</dd>
            <dt>{t("order.email")}</dt>
            <dd>{order.contactEmail ?? "—"}</dd>
            <dt>{t("order.delivery")}</dt>
            <dd>
              {area?.name ?? order.deliveryAreaId}
              {order.deliveryAddress ? ` · ${order.deliveryAddress.building}` : ""}
            </dd>
            <dt>{t("orders.total")}</dt>
            <dd>{formatMnt(order.total)}</dd>
            <dt>{t("order.payment")}</dt>
            <dd>
              {order.paymentMethod} · {payments.at(-1)?.status ?? "—"}
            </dd>
          </dl>
        </section>
        <section className="panel lab-card" aria-labelledby="status-title">
          <h2 id="status-title" className="lab-card-title">
            {t("orders.status")}
          </h2>
          <p>
            <span className="status-badge" data-status={order.status} data-testid="admin-order-status">
              {tStatus(order.status)}
            </span>
          </p>
          <form action={`/api/admin/orders/${order.number}`} method="post" className="lab-form">
            <div className="field">
              <label htmlFor="order-status">{t("order.newStatus")}</label>
              <select id="order-status" name="status" className="select" defaultValue={order.status}>
                {ADMIN_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {tStatus(s)}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-ink btn-sm">
              {t("order.change")}
            </button>
          </form>
          <p className="t-small lab-muted">{t("order.changeNote")}</p>
        </section>
      </div>
      <section className="lab-section" aria-labelledby="lines-title">
        <h2 id="lines-title" className="t-h3">
          {t("order.lines")}
        </h2>
        <ul className="lab-mini-list">
          {lines.map((l) => (
            <li key={l.id}>
              <span className="t-code">{l.sku}</span> · {l.nameMn}
              {l.optionsMn ? ` · ${l.optionsMn}` : ""} · × {l.qty} · {formatMnt(l.unitPrice * l.qty)}
            </li>
          ))}
        </ul>
      </section>
      <section className="lab-section" aria-labelledby="history-title">
        <h2 id="history-title" className="t-h3">
          {t("order.history")}
        </h2>
        <ul className="lab-mini-list">
          {events.map((e) => (
            <li key={e.id}>
              <span className="t-code">{formatDateTime(e.at)}</span> · {tEvent(e.status)}
              {e.noteMn ? ` · ${e.noteMn}` : ""}
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}
