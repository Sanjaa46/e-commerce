import { desc, sql } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { getDb } from "@/lib/db/client";
import { contextLogs, customers, orders, products, variants } from "@/lib/db/schema";
import { formatDateTime, formatMnt } from "@/lib/i18n/format";
import { LAB_SETTING, labSetting } from "@/lib/lab/settings";
import { widgetCorner, widgetMode, widgetPlan } from "@/lib/voicollo/config";

export async function generateMetadata() {
  const t = await getTranslations("lab.overview");
  return { title: t("title") };
}

/** Which secrets are configured — booleans only; values never leave the server. */
function secretPresence() {
  const names = [
    "VOICOLLO_IDENTITY_SECRET",
    "VOICOLLO_API_KEY",
    "VOICOLLO_WEBHOOK_SECRET",
    "WOO_CONSUMER_KEY",
    "WOO_CONSUMER_SECRET",
    "WOO_WEBHOOK_SECRET",
    "TOOLS_TOKEN",
    "FEED_TOKEN",
    "SMS_KEY",
    "SESSION_SECRET",
    "LAB_PASSCODE",
  ];
  return names.map((name) => ({ name, set: Boolean(process.env[name]?.trim()) }));
}

export default async function LabOverviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const t = await getTranslations("lab.overview");
  const params = await searchParams;
  const db = getDb();
  const [plan, mode, corner, resetAt, lastContext, counts] = await Promise.all([
    widgetPlan(),
    widgetMode(),
    widgetCorner(),
    labSetting(LAB_SETTING.dataResetAt),
    db.select().from(contextLogs).orderBy(desc(contextLogs.id)).limit(1).get(),
    Promise.all([
      db
        .select({ n: sql<number>`count(*)` })
        .from(products)
        .get(),
      db
        .select({ n: sql<number>`count(*)` })
        .from(variants)
        .get(),
      db
        .select({ n: sql<number>`count(*)` })
        .from(orders)
        .get(),
      db
        .select({ n: sql<number>`count(*)` })
        .from(customers)
        .get(),
    ]),
  ]);
  const [nProducts, nVariants, nOrders, nCustomers] = counts.map((c) => c?.n ?? 0);

  return (
    <LabShell active="overview">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        {params.reset === "done" ? (
          <p className="lab-flash" role="status">
            {t("resetDone", {
              products: params.products ?? "?",
              variants: params.variants ?? "?",
              orders: params.orders ?? "?",
            })}
          </p>
        ) : null}
        {params.saved ? (
          <p className="lab-flash" role="status">
            {t("saved")}
          </p>
        ) : null}
      </header>

      <div className="lab-grid">
        <section className="panel lab-card" aria-labelledby="widget-title">
          <h2 id="widget-title" className="lab-card-title">
            {t("widget")}
          </h2>
          <p className="lab-status" data-testid="widget-status" data-state={plan.render ? "on" : "off"}>
            <span className="lab-light" data-tone={plan.render ? "ok" : "warn"} aria-hidden="true" />
            {plan.render ? t("rendered") : t("notRendered")}
          </p>
          {!plan.render ? (
            <p className="lab-reason" data-testid="widget-reason" data-reason={plan.reason}>
              {t(`reason.${plan.reason}`)}
            </p>
          ) : null}
          <dl className="lab-dl">
            <dt>{t("src")}</dt>
            <dd className="t-code">{plan.render ? plan.src : "—"}</dd>
            <dt>{t("key")}</dt>
            <dd className="t-code">{plan.render ? plan.key : t("notSet")}</dd>
            <dt>{t("apiUrl")}</dt>
            <dd className="t-code">{plan.apiUrl ?? t("notSet")}</dd>
          </dl>
          <form action="/api/lab/settings" method="post" className="lab-form">
            <div className="field">
              <label htmlFor="widget_mode">{t("mode")}</label>
              <select id="widget_mode" name="widget_mode" className="select" defaultValue={mode}>
                <option value="auto">{t("modeAuto")}</option>
                <option value="stub">{t("modeStub")}</option>
                <option value="off">{t("modeOff")}</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="widget_corner">{t("corner")}</label>
              <select id="widget_corner" name="widget_corner" className="select" defaultValue={corner}>
                <option value="right">{t("cornerRight")}</option>
                <option value="left">{t("cornerLeft")}</option>
              </select>
            </div>
            <button type="submit" className="btn btn-line btn-sm">
              {t("save")}
            </button>
          </form>
        </section>

        <section className="panel lab-card" aria-labelledby="context-title">
          <h2 id="context-title" className="lab-card-title">
            {t("context")}
          </h2>
          {lastContext ? (
            <p className="lab-context" data-testid="last-context">
              <span className="t-code">cart_value {formatMnt(lastContext.cartValue)}</span>
              <span className="lab-muted">
                {" · "}
                {lastContext.path} · {formatDateTime(lastContext.at)} ·{" "}
                {lastContext.widgetReady ? t("widgetReady") : t("widgetMissing")}
              </span>
            </p>
          ) : (
            <p className="lab-muted">{t("contextNone")}</p>
          )}
        </section>

        <section className="panel lab-card" aria-labelledby="secrets-title">
          <h2 id="secrets-title" className="lab-card-title">
            {t("secrets")}
          </h2>
          <p className="t-small lab-muted">{t("secretsNote")}</p>
          <ul className="lab-secrets">
            {secretPresence().map((s) => (
              <li key={s.name}>
                <span className="lab-light" data-tone={s.set ? "ok" : "idle"} aria-hidden="true" />
                <span className="t-code">{s.name}</span>
                <span className="lab-muted">{s.set ? t("set") : t("notSet")}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel lab-card" aria-labelledby="data-title">
          <h2 id="data-title" className="lab-card-title">
            {t("data")}
          </h2>
          <dl className="lab-counts">
            <div>
              <dt>{t("products")}</dt>
              <dd>{nProducts}</dd>
            </div>
            <div>
              <dt>{t("variants")}</dt>
              <dd>{nVariants}</dd>
            </div>
            <div>
              <dt>{t("orders")}</dt>
              <dd>{nOrders}</dd>
            </div>
            <div>
              <dt>{t("customers")}</dt>
              <dd>{nCustomers}</dd>
            </div>
          </dl>
          <p className="t-small lab-muted">
            {t("resetAt")}: {resetAt ? formatDateTime(resetAt) : t("never")}
          </p>
          <form action="/api/lab/reset" method="post" className="lab-form">
            <p className="t-small">{t("resetNote")}</p>
            <label className="check">
              <input type="checkbox" name="logs" value="1" /> <span>{t("resetLogs")}</span>
            </label>
            <button type="submit" className="btn btn-ink btn-sm" data-testid="reset-data">
              {t("reset")}
            </button>
          </form>
        </section>
      </div>
    </LabShell>
  );
}
