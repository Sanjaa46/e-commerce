import { desc, gt, sql } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { CopyButton } from "@/components/ui/CopyButton";
import { getDb } from "@/lib/db/client";
import { voicolloBookings, voicolloCustomers, voicolloEvents, voicolloOrders } from "@/lib/db/schema";
import { formatDateTime, formatMnt } from "@/lib/i18n/format";
import { maskSecret } from "@/lib/lab/settings";
import { absoluteUrl } from "@/lib/site";
import { SAMPLE_TYPES } from "@/lib/voicollo/samples";
import { csatRating, handoffLink } from "@/lib/voicollo/webhook-data";
import { WEBHOOK_EVENTS, WEBHOOK_INJECTIONS, webhookInjection, webhookSecret } from "@/lib/voicollo/webhooks";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("lab.webhooks");
  return { title: t("title") };
}

const DAY = 24 * 60 * 60 * 1000;

function data(payload: string | null): Record<string, unknown> {
  try {
    return (JSON.parse(payload ?? "{}") as { data?: Record<string, unknown> }).data ?? {};
  } catch {
    return {};
  }
}

/**
 * /lab/webhooks — events from Voicollo (docs/03 §5): the address and secret to set
 * up, failure injection, a signed test event, the mirrors they fill, handoff
 * banners, CSAT ratings and the event stream with every signature verdict.
 */
export default async function LabWebhooksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const db = getDb();
  const since = new Date(Date.now() - DAY);
  const [t, secret, injection, events, recent, orders, bookings, people, counts] = await Promise.all([
    getTranslations("lab.webhooks"),
    webhookSecret(),
    webhookInjection(),
    db.select().from(voicolloEvents).orderBy(desc(voicolloEvents.seq)).limit(50).all(),
    db
      .select()
      .from(voicolloEvents)
      .where(gt(voicolloEvents.receivedAt, since))
      .orderBy(desc(voicolloEvents.seq))
      .all(),
    db.select().from(voicolloOrders).orderBy(desc(voicolloOrders.updatedAt)).limit(5).all(),
    db.select().from(voicolloBookings).orderBy(desc(voicolloBookings.createdAt)).limit(5).all(),
    db.select().from(voicolloCustomers).orderBy(desc(voicolloCustomers.updatedAt)).limit(5).all(),
    Promise.all([
      db
        .select({ n: sql<number>`count(*)` })
        .from(voicolloOrders)
        .get(),
      db
        .select({ n: sql<number>`count(*)` })
        .from(voicolloBookings)
        .get(),
      db
        .select({ n: sql<number>`count(*)` })
        .from(voicolloCustomers)
        .get(),
    ]),
  ]);
  const valid = (e: (typeof recent)[number]) => e.signature === "valid" && e.responseStatus === 200 && !e.duplicate;
  const handoffs = recent.filter((e) => valid(e) && e.type === "conversation.handoff");
  const ratings = recent.filter((e) => valid(e) && e.type === "csat.submitted");
  const address = absoluteUrl("/api/voicollo/webhook");
  const [nOrders, nBookings, nPeople] = counts.map((c) => c?.n ?? 0);

  return (
    <LabShell active="webhooks">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        <p className="lab-muted prose-tal">{t("body")}</p>
        {params.saved ? (
          <p className="lab-flash" role="status">
            {t("saved")}
          </p>
        ) : null}
        {params.tested ? (
          <p className="lab-flash" role="status" data-testid="webhook-tested" data-status={params.tested}>
            {params.tested === "no_secret" ? t("testedNoSecret") : t("tested", { status: params.tested })}
          </p>
        ) : null}
        {params.error ? (
          <p className="form-alert" role="alert">
            {t("errors.secret")}
          </p>
        ) : null}
        {handoffs.map((e) => {
          const link = handoffLink(data(e.payload));
          return (
            <p key={e.seq} className="lab-handoff" role="alert" data-testid="handoff-banner">
              <strong>{t("handoff")}</strong> · {formatDateTime(e.receivedAt)}
              {link ? (
                <>
                  {" "}
                  ·{" "}
                  <a href={link} className="link" target="_blank" rel="noopener noreferrer">
                    {t("openConversation")}
                  </a>
                </>
              ) : null}
            </p>
          );
        })}
      </header>

      <div className="lab-grid">
        <section className="panel lab-card" aria-labelledby="setup-title">
          <h2 id="setup-title" className="lab-card-title">
            {t("setup")}
          </h2>
          <p className="lab-copy-row">
            <span className="t-code" data-testid="webhook-address">
              {address}
            </span>
            <CopyButton value={address} what={t("address")} copy={t("copy")} copied={t("copied")} />
          </p>
          <p className="t-small lab-muted">
            {t("events")}: <span className="t-code">{WEBHOOK_EVENTS.join(", ")}</span>
          </p>
          <form action="/api/lab/webhooks" method="post" className="lab-form-stack">
            <input type="hidden" name="action" value="secret" />
            <div className="field">
              <label htmlFor="webhook-secret">{t("secret")}</label>
              <input
                id="webhook-secret"
                name="secret"
                type="password"
                className="input"
                autoComplete="off"
                placeholder={maskSecret(secret.value ?? undefined) ?? ""}
                aria-describedby="webhook-secret-hint"
              />
              <p id="webhook-secret-hint" className="field-hint" data-testid="webhook-secret-source">
                {t(`source.${secret.source}`)}
                {secret.value ? ` · ${maskSecret(secret.value)}` : ""} · {t("secretHint")}
              </p>
            </div>
            {secret.source === "lab" ? (
              <label className="check">
                <input type="checkbox" name="clear" value="1" /> <span>{t("clear")}</span>
              </label>
            ) : null}
            <button type="submit" className="btn btn-ink btn-sm">
              {t("save")}
            </button>
          </form>
        </section>

        <section className="panel lab-card" aria-labelledby="inject-title">
          <h2 id="inject-title" className="lab-card-title">
            {t("inject")}
          </h2>
          <p className="t-small">{t("injectNote")}</p>
          <form action="/api/lab/webhooks" method="post" className="lab-form-stack">
            <input type="hidden" name="action" value="inject" />
            <fieldset className="lab-switches">
              <legend className="visually-hidden">{t("inject")}</legend>
              {(["", ...WEBHOOK_INJECTIONS] as const).map((m) => (
                <label key={m || "none"} className="check">
                  <input type="radio" name="mode" value={m} defaultChecked={(injection ?? "") === m} />{" "}
                  <span>{t(`injections.${m || "none"}`)}</span>
                </label>
              ))}
            </fieldset>
            <button type="submit" className="btn btn-line btn-sm">
              {t("save")}
            </button>
          </form>
        </section>

        <section className="panel lab-card" aria-labelledby="test-title">
          <h2 id="test-title" className="lab-card-title">
            {t("test")}
          </h2>
          <p className="t-small">{t("testNote")}</p>
          <form action="/api/lab/webhooks" method="post" className="lab-form-stack">
            <input type="hidden" name="action" value="test" />
            <div className="field">
              <label htmlFor="test-type">{t("type")}</label>
              <select id="test-type" name="type" className="select" defaultValue="order.created">
                {SAMPLE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <label className="check">
              <input type="checkbox" name="wrong" value="1" /> <span>{t("wrong")}</span>
            </label>
            <button type="submit" className="btn btn-line btn-sm">
              {t("send")}
            </button>
          </form>
        </section>

        <section className="panel lab-card" aria-labelledby="mirrors-title">
          <h2 id="mirrors-title" className="lab-card-title">
            {t("mirrors")}
          </h2>
          <dl className="lab-counts" data-testid="mirror-counts">
            <div>
              <dt>{t("orders")}</dt>
              <dd>{nOrders}</dd>
            </div>
            <div>
              <dt>{t("bookings")}</dt>
              <dd>{nBookings}</dd>
            </div>
            <div>
              <dt>{t("customers")}</dt>
              <dd>{nPeople}</dd>
            </div>
          </dl>
          <ul className="lab-mini-list">
            {orders.map((o) => (
              <li key={o.id} data-testid="mirror-order">
                <span className="t-code">{o.number ?? o.id}</span> · {o.status ?? "—"} · {o.paymentStatus ?? "—"}
                {o.totalMnt !== null ? ` · ${formatMnt(o.totalMnt)}` : ""}
              </li>
            ))}
            {bookings.map((b) => (
              <li key={b.id} data-testid="mirror-booking">
                <span className="t-code">{b.number ?? b.id}</span> · {b.service ?? "—"} · {b.startsAt ?? "—"}
              </li>
            ))}
            {people.map((p) => (
              <li key={p.id} data-testid="mirror-customer">
                {p.name ?? p.id} · {p.siteCustomerId ? t("linked") : t("notLinked")}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {ratings.length ? (
        <section className="lab-section" aria-labelledby="csat-title">
          <h2 id="csat-title" className="t-h3">
            {t("csat")}
          </h2>
          <ul className="lab-mini-list">
            {ratings.map((e) => (
              <li key={e.seq} data-testid="csat">
                {formatDateTime(e.receivedAt)} · <strong>{csatRating(data(e.payload)) ?? "—"}</strong> / 5
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="lab-section" id="events" aria-labelledby="stream-title">
        <h2 id="stream-title" className="t-h3">
          {t("stream")}
        </h2>
        {events.length === 0 ? (
          <p className="lab-muted">{t("none")}</p>
        ) : (
          <ul className="outbox-list">
            {events.map((e) => (
              <li
                key={e.seq}
                className="outbox-item"
                data-type={e.type ?? ""}
                data-signature={e.signature}
                data-status={e.responseStatus}
                data-duplicate={e.duplicate ? "1" : undefined}
              >
                <p className="outbox-meta">
                  <span className="t-code">{formatDateTime(e.receivedAt)}</span> · <strong>{e.type ?? "?"}</strong> ·{" "}
                  <span className="t-code">{e.responseStatus}</span> ·{" "}
                  <span className="lab-light" data-tone={e.signature === "valid" ? "ok" : "bad"} aria-hidden="true" />{" "}
                  {t(`signature.${e.signature}`)}
                  {e.duplicate ? ` · ${t("duplicate")}` : ""}
                  {e.injected ? ` · ${t(`injections.${e.injected}`)}` : ""}
                  {e.processError ? ` · ${e.processError}` : e.processedAt ? ` · ${t("processed")}` : ""}
                </p>
                <p className="t-code t-small">
                  {e.eventId ?? "—"}
                  {e.signatureReason ? ` · ${e.signatureReason}` : ""}
                </p>
                {e.payload ? (
                  <details>
                    <summary>{t("payload")}</summary>
                    <pre className="outbox-body">{e.payload.slice(0, 4000)}</pre>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </LabShell>
  );
}
