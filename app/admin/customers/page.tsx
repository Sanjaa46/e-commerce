import { asc, desc, sql } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { AdminShell } from "@/components/admin/AdminShell";
import { getDb } from "@/lib/db/client";
import { customers, orders, voicolloCustomers } from "@/lib/db/schema";
import { formatDateTime, formatPhone } from "@/lib/i18n/format";

export async function generateMetadata() {
  const t = await getTranslations("admin");
  return { title: t("nav.customers") };
}

/** /admin/customers — site accounts, and the Voicollo customer each is linked to by customer.updated (docs/03 §5). */
export default async function AdminCustomersPage() {
  const db = getDb();
  const [t, list, links] = await Promise.all([
    getTranslations("admin"),
    db
      .select({
        id: customers.id,
        name: customers.name,
        phone: customers.phone,
        email: customers.email,
        points: customers.loyaltyPoints,
        marketing: customers.marketingConsent,
        orders: sql<number>`(select count(*) from ${orders} where ${orders.customerId} = ${customers.id})`,
      })
      .from(customers)
      .orderBy(asc(customers.createdAt))
      .all(),
    db.select().from(voicolloCustomers).orderBy(desc(voicolloCustomers.updatedAt)).all(),
  ]);
  const linked = new Map(links.filter((l) => l.siteCustomerId).map((l) => [l.siteCustomerId!, l]));
  return (
    <AdminShell active="customers">
      <header className="lab-head">
        <h1 className="t-h1">{t("customers.title")}</h1>
        <p className="lab-muted prose-tal">{t("customers.body")}</p>
      </header>
      <div className="admin-table-wrap" role="region" aria-label={t("customers.title")} tabIndex={0}>
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">{t("customers.name")}</th>
              <th scope="col">{t("customers.contact")}</th>
              <th scope="col">{t("customers.orders")}</th>
              <th scope="col">{t("customers.points")}</th>
              <th scope="col">Voicollo</th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => {
              const link = linked.get(c.id);
              return (
                <tr key={c.id} data-id={c.id}>
                  <td>
                    {c.name}
                    <br />
                    <span className="t-code t-small lab-muted">{c.id}</span>
                  </td>
                  <td>
                    {c.phone ? formatPhone(c.phone) : "—"}
                    <br />
                    <span className="t-small">{c.email ?? "—"}</span>
                  </td>
                  <td>{c.orders}</td>
                  <td>{c.points}</td>
                  <td data-testid="voicollo-link">
                    {link ? (
                      <>
                        <span className="t-code">{link.id}</span>
                        <br />
                        <span className="t-small lab-muted">{formatDateTime(link.updatedAt)}</span>
                      </>
                    ) : (
                      <span className="lab-muted">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
