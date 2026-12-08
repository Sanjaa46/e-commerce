import { and, desc, eq, gte, sql } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { ScenarioFlash } from "@/components/lab/ScenarioFlash";
import { StatusLights } from "@/components/lab/StatusLights";
import { contentScenarioState } from "@/lib/content/overrides";
import { getDb } from "@/lib/db/client";
import { customers, orders, products, variants, voicolloEvents } from "@/lib/db/schema";
import { feedBreak } from "@/lib/feeds/respond";
import { clientAddressFrom } from "@/lib/http/rate-limit";
import { openedAt } from "@/lib/http/request";
import { formatClock, formatDateTime, formatMnt } from "@/lib/i18n/format";
import { crawlStats } from "@/lib/lab/crawl";
import { lastEvents, type LabEvent } from "@/lib/lab/events";
import { DEFAULT_CART_TARGET } from "@/lib/lab/scenarios";
import { LAB_SETTING, labSetting } from "@/lib/lab/settings";
import { labStatus } from "@/lib/lab/status";
import { siteAddress } from "@/lib/site";
import { widgetCorner, widgetMode, widgetPlan } from "@/lib/voicollo/config";
import { handoffLink } from "@/lib/voicollo/webhook-data";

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

const DAY = 24 * 60 * 60 * 1000;

function ScenarioButton({
  scenario,
  fields = {},
  label,
  testId,
  pressed,
}: {
  scenario: string;
  fields?: Record<string, string>;
  label: string;
  testId: string;
  pressed?: boolean;
}) {
  return (
    <form action="/api/lab/scenarios" method="post">
      <input type="hidden" name="scenario" value={scenario} />
      <input type="hidden" name="from" value="/lab#scenarios" />
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        className="btn btn-line btn-sm"
        data-testid={testId}
        data-active={pressed ? "1" : undefined}
      >
        {label}
      </button>
    </form>
  );
}

function statusTone(status: number | null, error: string | null) {
  if (error || status === null) return "bad";
  if (status < 300) return "ok";
  if (status < 400) return "warn";
  return "bad";
}

export default async function LabOverviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const t = await getTranslations("lab.overview");
  const ts = await getTranslations("lab.scenarios");
  const tw = await getTranslations("lab.webhooks");
  const params = await searchParams;
  const db = getDb();
  const now = new Date();
  const requestHeaders = await headers();
  const visitor = clientAddressFrom(requestHeaders);
  const [plan, mode, corner, resetAt, status, events, content, broken, handoffs, counts, batbold, crawl] =
    await Promise.all([
      widgetPlan(),
      widgetMode(),
      widgetCorner(),
      labSetting(LAB_SETTING.dataResetAt),
      labStatus(siteAddress(), openedAt(requestHeaders)),
      lastEvents(12),
      contentScenarioState(),
      feedBreak(),
      db
        .select()
        .from(voicolloEvents)
        .where(
          and(
            eq(voicolloEvents.type, "conversation.handoff"),
            eq(voicolloEvents.signature, "valid"),
            eq(voicolloEvents.duplicate, false),
            gte(voicolloEvents.receivedAt, new Date(now.getTime() - DAY)),
          ),
        )
        .orderBy(desc(voicolloEvents.seq))
        .limit(3),
      Promise.all(
        [products, variants, orders, customers].map((table) =>
          db
            .select({ n: sql<number>`count(*)` })
            .from(table)
            .get(),
        ),
      ),
      db.select({ name: customers.name }).from(customers).where(eq(customers.persona, "batbold")).get(),
      crawlStats(now),
    ]);
  const [nProducts, nVariants, nOrders, nCustomers] = counts.map((c) => c?.n ?? 0);
  const firstName = batbold?.name.split(" ")[0] ?? "Батболд";
  const retiredTopic = content.retired[0];

  const eventLine = (e: LabEvent) => (
    <li key={e.id} className="lab-event" data-kind={e.kind} data-direction={e.direction}>
      <time dateTime={e.at.toISOString()} className="lab-event-time t-code">
        {formatClock(e.at)}
      </time>
      <span className="lab-event-dir" aria-hidden="true">
        {e.direction === "in" ? "←" : "→"}
      </span>
      <span className="visually-hidden">{t(`direction.${e.direction}`)}</span>
      <span className="lab-event-kind">{t.has(`kinds.${e.kind}`) ? t(`kinds.${e.kind}`) : e.kind}</span>
      <Link href={e.href} className="lab-event-name t-code">
        {e.name}
      </Link>
      {e.ref ? <span className="lab-event-ref t-code">{e.ref}</span> : null}
      {e.signature ? (
        <span className="lab-event-sig" data-ok={e.signature === "valid" ? "1" : "0"}>
          {e.signature === "valid" ? `✓ ${t("signature")}` : `✗ ${t("signature")}`}
        </span>
      ) : null}
      {e.durationMs !== null ? <span className="lab-muted">{e.durationMs} ms</span> : null}
      <span className="lab-event-status t-code" data-tone={statusTone(e.status, e.error)}>
        {e.status ?? e.error ?? "—"}
      </span>
    </li>
  );

  return (
    <LabShell active="overview">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        {params.saved ? (
          <p className="lab-flash" role="status">
            {t("saved")}
          </p>
        ) : null}
        <ScenarioFlash done={params.done} />
        {handoffs.map((e) => {
          let link: string | null = null;
          try {
            link = handoffLink((JSON.parse(e.payload ?? "{}") as { data?: Record<string, unknown> }).data ?? {});
          } catch {}
          return (
            <p key={e.seq} className="lab-handoff" role="alert" data-testid="handoff-banner">
              <strong>{tw("handoff")}</strong> · {formatDateTime(e.receivedAt)}
              {link ? (
                <>
                  {" · "}
                  <a href={link} className="link" target="_blank" rel="noopener noreferrer">
                    {tw("openConversation")}
                  </a>
                </>
              ) : null}
            </p>
          );
        })}
      </header>

      <section className="panel lab-card lab-band" aria-labelledby="status-title" data-testid="voicollo-status">
        <h2 id="status-title" className="lab-card-title">
          {t("voicollo")}
        </h2>
        <StatusLights lights={status.lights.filter((l) => l.key !== "identity")} now={now} />
        <p className="lab-context" data-testid="last-context">
          <span className="lab-muted">{t("contextSent")}:</span>{" "}
          {status.context ? (
            <>
              <span className="t-code">cart_value {formatMnt(status.context.cartValue)}</span>
              {" · "}
              <span>
                {t("identity")}: {status.identityName ?? t("anonymous")}
              </span>
              <span className="lab-muted">
                {" · "}
                {status.context.path} · {formatDateTime(status.context.at)}
              </span>
            </>
          ) : (
            <span className="lab-muted">{t("contextNone")}</span>
          )}
        </p>
        <p className="lab-context" data-testid="visitor-address" data-known={visitor === "unknown" ? "0" : "1"}>
          <span className="lab-muted">{t("visitor")}:</span>{" "}
          <span className="t-code">{visitor === "unknown" ? t("visitorUnknown") : visitor}</span>
          <span className="lab-muted">
            {" · "}
            {visitor === "unknown" ? t("visitorUnknownNote") : t("visitorNote")}
          </span>
        </p>
      </section>

      <section className="lab-section" id="scenarios" aria-labelledby="scenarios-title">
        <div className="lab-section-head">
          <h2 id="scenarios-title" className="t-h3">
            {ts("title")}
          </h2>
          <Link href="/lab/scenarios" className="link-quiet">
            {t("scenariosAll")}
          </Link>
        </div>
        <div className="lab-scenario-row">
          <ScenarioButton
            scenario="fill-cart"
            fields={{ target: String(DEFAULT_CART_TARGET) }}
            label={ts("fillCart", { value: formatMnt(DEFAULT_CART_TARGET) })}
            testId="scenario-fill-cart"
          />
          <ScenarioButton
            scenario="login"
            fields={{ persona: "batbold" }}
            label={ts("loginAs", { name: firstName })}
            testId="scenario-login"
          />
          <ScenarioButton scenario="new-visitor" label={ts("newVisitor")} testId="scenario-new-visitor" />
          {content.returnPolicy ? (
            <ScenarioButton
              scenario="return-policy"
              fields={{ action: "restore" }}
              label={ts("restorePolicy")}
              testId="scenario-return-policy"
              pressed
            />
          ) : (
            <ScenarioButton
              scenario="return-policy"
              fields={{ action: "edit" }}
              label={ts("editPolicy")}
              testId="scenario-return-policy"
            />
          )}
          {retiredTopic ? (
            <ScenarioButton
              scenario="retire"
              fields={{ topic: retiredTopic, action: "restore" }}
              label={ts("restorePage")}
              testId="scenario-retire"
              pressed
            />
          ) : (
            <ScenarioButton
              scenario="retire"
              fields={{ topic: "belgiin-kart", action: "retire" }}
              label={ts("retirePage")}
              testId="scenario-retire"
            />
          )}
          {broken ? (
            <ScenarioButton
              scenario="feed"
              fields={{ mode: "none" }}
              label={ts("fixFeed")}
              testId="scenario-feed"
              pressed
            />
          ) : (
            <ScenarioButton scenario="feed" fields={{ mode: "html" }} label={ts("breakFeed")} testId="scenario-feed" />
          )}
        </div>
      </section>

      <section className="lab-section" aria-labelledby="events-title">
        <div className="lab-section-head">
          <h2 id="events-title" className="t-h3">
            {t("events")}
          </h2>
        </div>
        {events.length ? (
          <ol className="lab-events" data-testid="last-events">
            {events.map(eventLine)}
          </ol>
        ) : (
          <p className="lab-muted">{t("eventsNone")}</p>
        )}
        <p className="lab-crawl t-small" data-testid="crawl-summary" data-closed={crawl.closed.length}>
          <span
            className="lab-light"
            data-tone={crawl.closed.length ? "bad" : crawl.day ? "ok" : "idle"}
            aria-hidden="true"
          />
          <span>
            {t("crawl", {
              n: crawl.day,
              robots: crawl.robotsAt ? formatDateTime(crawl.robotsAt) : t("crawlNever"),
              sitemap: crawl.sitemapAt ? formatDateTime(crawl.sitemapAt) : t("crawlNever"),
            })}
            {crawl.closed.length ? <strong> · {t("crawlClosed", { n: crawl.closed.length })}</strong> : null}{" "}
            <Link href="/lab/analytics#crawl" className="link">
              {t("crawlMore")}
            </Link>
          </span>
        </p>
      </section>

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
          <p>
            <Link href="/lab/reset" className="link">
              {t("resetLink")}
            </Link>
          </p>
        </section>
      </div>
    </LabShell>
  );
}
