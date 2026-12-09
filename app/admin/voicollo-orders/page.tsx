import { desc } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { AdminShell } from "@/components/admin/AdminShell";
import { getDb } from "@/lib/db/client";
import { voicolloOrders } from "@/lib/db/schema";
import { formatDateTime, formatMnt } from "@/lib/i18n/format";
import { VOICOLLO_ORDER_STATUSES } from "@/lib/voicollo/public-api";

export async function generateMetadata() {
  const t = await getTranslations("admin");
  return { title: t("nav.voicollo-orders") };
}

/**
 * /admin/voicollo-orders — orders taken by Voicollo's bot (CB-…), mirrored from its
 * webhooks (docs/03 §3); the buttons move one on through the public API.
 */
export default async function AdminVoicolloOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [t, params, list] = await Promise.all([
    getTranslations("admin"),
    searchParams,
    getDb().select().from(voicolloOrders).orderBy(desc(voicolloOrders.updatedAt)).limit(100).all(),
  ]);
  return (
    <AdminShell active="voicollo-orders">
      <header className="lab-head">
        <h1 className="t-h1">{t("chatOrders.title")}</h1>
        <p className="lab-muted prose-tal">{t("chatOrders.body")}</p>
        {params.patched ? (
          <p className="lab-flash" role="status" data-testid="admin-flash" data-status={params.status ?? ""}>
            {t("chatOrders.patched", { id: params.patched, status: params.status ?? "—" })}
            {params.reason ? (
              <>
                {" "}
                <span className="t-code" data-testid="admin-flash-reason">
                  {params.reason}
                </span>
              </>
            ) : null}
          </p>
        ) : null}
      </header>
      {list.length === 0 ? (
        <p className="lab-muted">{t("chatOrders.none")}</p>
      ) : (
        <ul className="outbox-list">
          {list.map((o) => (
            <li key={o.id} className="outbox-item" data-id={o.id}>
              <p className="outbox-meta">
                <span className="t-code">{o.number ?? o.id}</span> · {formatDateTime(o.updatedAt)} · {o.lastEvent}
              </p>
              <p>
                <strong>{o.status ?? "—"}</strong> · {o.paymentStatus ?? "—"}
                {o.totalMnt !== null ? ` · ${formatMnt(o.totalMnt)}` : ""}
                {o.customerName ? ` · ${o.customerName}` : ""}
              </p>
              {o.items ? <p className="t-small lab-muted">{o.items}</p> : null}
              <form
                action={`/api/admin/voicollo-orders/${encodeURIComponent(o.id)}`}
                method="post"
                className="lab-form"
              >
                <div className="field">
                  <label htmlFor={`status-${o.id}`}>{t("chatOrders.newStatus")}</label>
                  <select id={`status-${o.id}`} name="status" className="select" defaultValue="shipped">
                    {VOICOLLO_ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="btn btn-line btn-sm">
                  {t("chatOrders.send")}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
