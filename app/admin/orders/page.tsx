import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AdminShell } from "@/components/admin/AdminShell";
import { ADMIN_STATUSES } from "@/lib/admin/orders";
import { getDb } from "@/lib/db/client";
import { orders, type OrderStatus } from "@/lib/db/schema";
import { formatDateTime, formatMnt, formatPhone } from "@/lib/i18n/format";

export async function generateMetadata() {
  const t = await getTranslations("admin");
  return { title: t("nav.orders") };
}

/** /admin/orders — the site's own orders (TAL-…), with a way to cancel the unpaid ones that have run out of time. */
export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const status = (ADMIN_STATUSES as readonly string[]).includes(params.status ?? "")
    ? (params.status as OrderStatus)
    : null;
  const [t, tStatus, list] = await Promise.all([
    getTranslations("admin"),
    getTranslations("order.status"),
    getDb()
      .select()
      .from(orders)
      .where(status ? eq(orders.status, status) : undefined)
      .orderBy(desc(orders.placedAt))
      .limit(100)
      .all(),
  ]);
  const now = Date.now();
  return (
    <AdminShell active="orders">
      <header className="lab-head">
        <h1 className="t-h1">{t("orders.title")}</h1>
        <p className="lab-muted prose-tal">{t("orders.body")}</p>
        {params.cancelled ? (
          <p className="lab-flash" role="status" data-testid="admin-flash">
            {t("orders.cancelled", { count: Number(params.cancelled) || 0 })}
          </p>
        ) : null}
      </header>
      <div className="admin-toolbar">
        <form method="get" className="lab-form">
          <div className="field">
            <label htmlFor="status-filter">{t("orders.filter")}</label>
            <select id="status-filter" name="status" className="select" defaultValue={status ?? ""}>
              <option value="">{t("orders.all")}</option>
              {ADMIN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {tStatus(s)}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-line btn-sm">
            {t("orders.show")}
          </button>
        </form>
        <form action="/api/admin/orders/cancel-expired" method="post">
          <button type="submit" className="btn btn-line btn-sm">
            {t("orders.cancelExpired")}
          </button>
        </form>
      </div>
      <div className="admin-table-wrap" role="region" aria-label={t("orders.title")} tabIndex={0}>
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">{t("orders.number")}</th>
              <th scope="col">{t("orders.placed")}</th>
              <th scope="col">{t("orders.customer")}</th>
              <th scope="col">{t("orders.status")}</th>
              <th scope="col">{t("orders.total")}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((o) => (
              <tr key={o.id} data-number={o.number} data-status={o.status}>
                <td className="t-code">
                  <Link href={`/admin/orders/${o.number}`} className="link">
                    {o.number}
                  </Link>
                </td>
                <td>{formatDateTime(o.placedAt)}</td>
                <td>
                  {o.contactName} · {formatPhone(o.contactPhone)}
                </td>
                <td>
                  <span className="status-badge" data-status={o.status}>
                    {tStatus(o.status)}
                  </span>
                  {o.status === "awaiting_payment" && o.paymentDeadline && o.paymentDeadline.getTime() < now ? (
                    <span className="lab-muted"> · {t("orders.overdue")}</span>
                  ) : null}
                </td>
                <td>{formatMnt(o.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
