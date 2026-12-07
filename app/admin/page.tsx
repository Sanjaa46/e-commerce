import { and, eq, isNotNull, lt, sql } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AdminShell } from "@/components/admin/AdminShell";
import { getDb } from "@/lib/db/client";
import { orders, products, voicolloBookings, voicolloCustomers, voicolloOrders } from "@/lib/db/schema";

export async function generateMetadata() {
  const t = await getTranslations("admin");
  return { title: t("nav.overview") };
}

/** /admin — the mock back office (docs/01 §6): catalog changes, the order mirrors and the public API. */
export default async function AdminPage() {
  const db = getDb();
  const count = async (q: Promise<{ n: number } | undefined>) => (await q)?.n ?? 0;
  const n = sql<number>`count(*)`;
  const [t, nProducts, nActive, nOrders, nWaiting, nExpired, nChat, nBookings, nPeople] = await Promise.all([
    getTranslations("admin"),
    count(db.select({ n }).from(products).get()),
    count(db.select({ n }).from(products).where(eq(products.status, "active")).get()),
    count(db.select({ n }).from(orders).get()),
    count(db.select({ n }).from(orders).where(eq(orders.status, "awaiting_payment")).get()),
    count(
      db
        .select({ n })
        .from(orders)
        .where(
          and(
            eq(orders.status, "awaiting_payment"),
            isNotNull(orders.paymentDeadline),
            lt(orders.paymentDeadline, new Date()),
          ),
        )
        .get(),
    ),
    count(db.select({ n }).from(voicolloOrders).get()),
    count(db.select({ n }).from(voicolloBookings).get()),
    count(db.select({ n }).from(voicolloCustomers).get()),
  ]);
  const tiles = [
    { href: "/admin/products", label: t("overview.products"), value: `${nActive} / ${nProducts}` },
    { href: "/admin/orders", label: t("overview.orders"), value: nOrders },
    { href: "/admin/orders?status=awaiting_payment", label: t("overview.waiting"), value: nWaiting },
    { href: "/admin/orders", label: t("overview.expired"), value: nExpired },
    { href: "/admin/voicollo-orders", label: t("overview.chatOrders"), value: nChat },
    { href: "/admin/bookings", label: t("overview.bookings"), value: nBookings },
    { href: "/admin/customers", label: t("overview.linked"), value: nPeople },
  ];
  return (
    <AdminShell active="overview">
      <header className="lab-head">
        <h1 className="t-h1">{t("overview.title")}</h1>
        <p className="lab-muted prose-tal">{t("overview.body")}</p>
      </header>
      <ul className="admin-tiles">
        {tiles.map((tile) => (
          <li key={tile.label}>
            <Link href={tile.href} className="admin-tile">
              <span className="admin-tile-value">{tile.value}</span>
              <span className="admin-tile-label">{tile.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
