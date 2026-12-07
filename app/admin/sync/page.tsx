import { desc, like } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { AdminShell } from "@/components/admin/AdminShell";
import { getDb } from "@/lib/db/client";
import { outboundCalls } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/i18n/format";
import { takeReveal } from "@/lib/lab/reveal";
import type { ApiCall, PushCall } from "@/lib/voicollo/public-api";
import { publicApi } from "@/lib/voicollo/public-api";

export async function generateMetadata() {
  const t = await getTranslations("admin");
  return { title: t("nav.sync") };
}

type Result = { kind: "catalog" | "stock" | "faq"; push?: { items: number; calls: PushCall[] }; faq?: ApiCall };

/**
 * /admin/sync — pushes to Voicollo's public API (docs/03 §2.4, §6.2): the catalog in
 * calls of at most 500 with per-row results, a stock-only push, and the FAQ.
 */
export default async function AdminSyncPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [t, params, api, calls] = await Promise.all([
    getTranslations("admin"),
    searchParams,
    publicApi(),
    getDb()
      .select()
      .from(outboundCalls)
      .where(like(outboundCalls.kind, "public_api.%"))
      .orderBy(desc(outboundCalls.id))
      .limit(15)
      .all(),
  ]);
  const raw = takeReveal(params.result);
  const result = raw ? (JSON.parse(raw) as Result) : null;
  const ready = Boolean(api.base && api.key);
  return (
    <AdminShell active="sync">
      <header className="lab-head">
        <h1 className="t-h1">{t("sync.title")}</h1>
        <p className="lab-muted prose-tal">{t("sync.body")}</p>
        {!ready ? (
          <p className="lab-reason" data-testid="sync-not-ready">
            {t("sync.notReady")}
          </p>
        ) : null}
      </header>
      <div className="admin-toolbar">
        {(["catalog", "stock", "faq"] as const).map((action) => (
          <form key={action} action="/api/admin/sync" method="post">
            <input type="hidden" name="action" value={action} />
            <button type="submit" className={`btn btn-sm ${action === "catalog" ? "btn-ink" : "btn-line"}`}>
              {t(`sync.${action}`)}
            </button>
          </form>
        ))}
      </div>

      {result ? (
        <section
          className="lab-section"
          aria-labelledby="result-title"
          data-testid="sync-result"
          data-kind={result.kind}
        >
          <h2 id="result-title" className="t-h3">
            {t("sync.result")}
          </h2>
          {result.faq ? <p>{t("sync.faqResult", { status: result.faq.status ?? result.faq.error ?? "—" })}</p> : null}
          {result.push ? (
            <>
              <p>{t("sync.pushResult", { items: result.push.items, calls: result.push.calls.length })}</p>
              <ul className="outbox-list">
                {result.push.calls.map((c) => {
                  const failed = c.rows.filter((r) => !r.ok);
                  return (
                    <li key={c.idempotencyKey} className="outbox-item" data-status={c.status ?? c.error ?? ""}>
                      <p className="outbox-meta">
                        <span className="t-code">{c.idempotencyKey}</span> · {c.items} ·{" "}
                        <strong>{c.status ?? c.error}</strong>
                      </p>
                      {c.rows.length ? (
                        <p>{t("sync.rows", { ok: c.rows.length - failed.length, failed: failed.length })}</p>
                      ) : null}
                      {failed.length ? (
                        <ul className="lab-mini-list" data-testid="sync-failed-rows">
                          {failed.map((r, i) => (
                            <li key={`${r.sku}-${i}`}>
                              <span className="t-code">{r.sku ?? "?"}</span> · <strong>{r.code ?? "error"}</strong>
                              {r.message ? ` · ${r.message}` : ""}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}

      <section className="lab-section" aria-labelledby="calls-title">
        <h2 id="calls-title" className="t-h3">
          {t("sync.calls")}
        </h2>
        {calls.length === 0 ? (
          <p className="lab-muted">{t("sync.none")}</p>
        ) : (
          <ul className="lab-mini-list">
            {calls.map((c) => (
              <li key={c.id}>
                <span className="t-code">{formatDateTime(c.at)}</span> · {c.kind} · {c.method} ·{" "}
                <strong>{c.status ?? c.error}</strong>
                {c.note ? ` · ${c.note}` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminShell>
  );
}
