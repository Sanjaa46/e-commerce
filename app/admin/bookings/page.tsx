import { desc } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { AdminShell } from "@/components/admin/AdminShell";
import { getDb } from "@/lib/db/client";
import { voicolloBookings } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/i18n/format";

export async function generateMetadata() {
  const t = await getTranslations("admin");
  return { title: t("nav.bookings") };
}

/** /admin/bookings — bookings made in the Voicollo chat, as booking.created reports them (docs/03 §7). */
export default async function AdminBookingsPage() {
  const [t, list] = await Promise.all([
    getTranslations("admin"),
    getDb().select().from(voicolloBookings).orderBy(desc(voicolloBookings.createdAt)).limit(100).all(),
  ]);
  return (
    <AdminShell active="bookings">
      <header className="lab-head">
        <h1 className="t-h1">{t("bookings.title")}</h1>
        <p className="lab-muted prose-tal">{t("bookings.body")}</p>
      </header>
      {list.length === 0 ? (
        <p className="lab-muted">{t("bookings.none")}</p>
      ) : (
        <ul className="outbox-list">
          {list.map((b) => (
            <li key={b.id} className="outbox-item" data-id={b.id}>
              <p className="outbox-meta">
                <span className="t-code">{b.number ?? b.id}</span> · {formatDateTime(b.createdAt)} · {b.status ?? "—"}
              </p>
              <p>
                <strong>{b.service ?? "—"}</strong> · {b.staff ?? "—"} · {b.startsAt ?? "—"}
                {b.customerName ? ` · ${b.customerName}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
