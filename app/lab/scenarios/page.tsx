import { inArray } from "drizzle-orm";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { LabShell } from "@/components/lab/LabShell";
import { Playbook } from "@/components/lab/Playbook";
import { ScenarioFlash } from "@/components/lab/ScenarioFlash";
import { currentCustomer } from "@/lib/auth/session";
import { readCart } from "@/lib/cart/cart";
import { contentScenarioState, RETIRABLE_TOPICS, RETURN_POLICY, RETURN_POLICY_EDIT } from "@/lib/content/overrides";
import { getDb } from "@/lib/db/client";
import { customers } from "@/lib/db/schema";
import { FEED_BREAKS, feedBreak } from "@/lib/feeds/respond";
import { toLocale } from "@/lib/i18n/config";
import { formatDateTime, formatMnt } from "@/lib/i18n/format";
import { CART_TARGET_LIMITS, CART_TARGETS, DEFAULT_CART_TARGET, LOGIN_PERSONAS } from "@/lib/lab/scenarios";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("lab.scenarios");
  return { title: t("title") };
}

function Hidden({ scenario, fields = {} }: { scenario: string; fields?: Record<string, string> }) {
  return (
    <>
      <input type="hidden" name="scenario" value={scenario} />
      <input type="hidden" name="from" value="/lab/scenarios" />
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}

function Tile({ id, title, refs, children }: { id: string; title: string; refs: string; children: ReactNode }) {
  return (
    <section className="panel lab-card lab-scenario" id={id} aria-labelledby={`${id}-title`} data-testid={`tile-${id}`}>
      <div className="lab-scenario-head">
        <h2 id={`${id}-title`} className="lab-card-title">
          {title}
        </h2>
        <span className="t-code lab-muted">{refs}</span>
      </div>
      {children}
    </section>
  );
}

/**
 * /lab/scenarios — docs/05's shortcuts: each tile puts the site (or the tester's own
 * browser) into the starting state of the playbook rows it names, and undoes it.
 */
export default async function LabScenariosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const locale = toLocale(await getLocale());
  const [t, tHelp, tFeeds, content, broken, cart, me, personas] = await Promise.all([
    getTranslations("lab.scenarios"),
    getTranslations("help"),
    getTranslations("lab.feeds.breaks"),
    contentScenarioState(),
    feedBreak(),
    readCart(locale),
    currentCustomer(),
    getDb()
      .select({ persona: customers.persona, name: customers.name, email: customers.email })
      .from(customers)
      .where(inArray(customers.persona, [...LOGIN_PERSONAS])),
  ]);
  const byPersona = new Map(personas.map((p) => [p.persona, p]));
  const topicName = (topic: string) => (tHelp.has(`topicNames.${topic}`) ? tHelp(`topicNames.${topic}`) : topic);
  const edit = RETURN_POLICY_EDIT[locale];

  return (
    <LabShell active="scenarios">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        <p className="lab-muted prose-tal">{t("intro")}</p>
        <ScenarioFlash done={params.done} />
      </header>

      <div className="lab-grid lab-scenarios">
        <Tile id="cart" title={t("cart.title")} refs="P-02 · P-03 · R2 · R8">
          <p className="t-small">{t("cart.body")}</p>
          <p className="t-small" data-testid="cart-now">
            {t("cart.now")}: <strong>{formatMnt(cart.valueMnt)}</strong>
          </p>
          <form action="/api/lab/scenarios" method="post" className="lab-form">
            <Hidden scenario="fill-cart" />
            <div className="field">
              <label htmlFor="cart-target">{t("cart.target")}</label>
              <select id="cart-target" name="target" className="select" defaultValue={String(DEFAULT_CART_TARGET)}>
                {CART_TARGETS.map((value) => (
                  <option key={value} value={value}>
                    {formatMnt(value)}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-ink btn-sm" data-testid="fill-cart">
              {t("cart.fill")}
            </button>
          </form>
          <form action="/api/lab/scenarios" method="post" className="lab-form">
            <Hidden scenario="fill-cart" />
            <div className="field">
              <label htmlFor="cart-custom">{t("cart.custom")}</label>
              <input
                id="cart-custom"
                name="target"
                type="number"
                inputMode="numeric"
                className="input"
                min={CART_TARGET_LIMITS.min}
                max={CART_TARGET_LIMITS.max}
                step={1000}
                required
              />
            </div>
            <button type="submit" className="btn btn-line btn-sm">
              {t("cart.fill")}
            </button>
          </form>
        </Tile>

        <Tile id="login" title={t("login.title")} refs="I-01 · I-02 · I-05">
          <p className="t-small">{t("login.body")}</p>
          <p className="t-small" data-testid="signed-in">
            {t("login.now")}: <strong>{me?.name ?? t("login.nobody")}</strong>
          </p>
          <form action="/api/lab/scenarios" method="post" className="lab-form">
            <Hidden scenario="login" />
            <div className="field">
              <label htmlFor="login-persona">{t("login.persona")}</label>
              <select id="login-persona" name="persona" className="select" defaultValue="batbold">
                {LOGIN_PERSONAS.filter((p) => byPersona.has(p)).map((p) => (
                  <option key={p} value={p}>
                    {byPersona.get(p)!.name}
                    {byPersona.get(p)!.email ? "" : ` · ${t("login.phoneOnly")}`}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-ink btn-sm">
              {t("login.go")}
            </button>
          </form>
        </Tile>

        <Tile id="visitor" title={t("visitor.title")} refs="P-05 · R4 · R5">
          <p className="t-small">{t("visitor.body")}</p>
          <form action="/api/lab/scenarios" method="post">
            <Hidden scenario="new-visitor" />
            <button type="submit" className="btn btn-ink btn-sm">
              {t("newVisitor")}
            </button>
          </form>
        </Tile>

        <Tile id="policy" title={t("policy.title")} refs="N-02 · N-03">
          <p className="t-small">{t("policy.body")}</p>
          <dl className="lab-dl">
            <dt>{t("policy.before")}</dt>
            <dd>«{edit.from}»</dd>
            <dt>{t("policy.after")}</dt>
            <dd>«{edit.to}»</dd>
          </dl>
          <p
            className="lab-status"
            data-testid="policy-state"
            data-state={content.returnPolicy ? "edited" : "original"}
          >
            <span className="lab-light" data-tone={content.returnPolicy ? "warn" : "ok"} aria-hidden="true" />
            {content.returnPolicy
              ? t("policy.edited", { at: formatDateTime(content.returnPolicy.updatedAt) })
              : t("policy.original")}
          </p>
          <div className="lab-actions">
            <form action="/api/lab/scenarios" method="post">
              <Hidden scenario="return-policy" fields={{ action: content.returnPolicy ? "restore" : "edit" }} />
              <button type="submit" className="btn btn-ink btn-sm" data-testid="policy-toggle">
                {content.returnPolicy ? t("restorePolicy") : t("editPolicy")}
              </button>
            </form>
            <Link href={`/help/${RETURN_POLICY.topic}`} className="link">
              {t("policy.view")}
            </Link>
          </div>
        </Tile>

        <Tile id="retire" title={t("retire.title")} refs="N-01 · N-04">
          <p className="t-small">{t("retire.body")}</p>
          <ul className="lab-mini-list lab-retire-list">
            {RETIRABLE_TOPICS.map((topic) => {
              const retired = content.retired.includes(topic);
              return (
                <li key={topic} data-testid={`retire-${topic}`} data-state={retired ? "retired" : "live"}>
                  <span className="lab-status">
                    <span className="lab-light" data-tone={retired ? "bad" : "ok"} aria-hidden="true" />
                    <Link href={`/help/${topic}`} className="link">
                      {topicName(topic)}
                    </Link>
                    <span className="lab-muted">· {retired ? t("retire.gone") : t("retire.live")}</span>
                  </span>
                  <form action="/api/lab/scenarios" method="post">
                    <Hidden scenario="retire" fields={{ topic, action: retired ? "restore" : "retire" }} />
                    <button type="submit" className="btn btn-line btn-sm">
                      {retired ? t("restorePage") : t("retire.go")}
                      <span className="visually-hidden">: {topicName(topic)}</span>
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        </Tile>

        <Tile id="feed" title={t("feed.title")} refs="C-04 · C-07">
          <p className="t-small">{t("feed.body")}</p>
          <p className="lab-status" data-testid="feed-state" data-state={broken ?? "none"}>
            <span className="lab-light" data-tone={broken ? "bad" : "ok"} aria-hidden="true" />
            <span className="t-code">/feeds/products.json</span>
            <span className="lab-muted">· {tFeeds(broken ?? "none")}</span>
          </p>
          <form action="/api/lab/scenarios" method="post" className="lab-form">
            <Hidden scenario="feed" />
            <div className="field">
              <label htmlFor="feed-mode">{t("feed.mode")}</label>
              <select id="feed-mode" name="mode" className="select" defaultValue={broken ?? "html"}>
                {(["none", ...FEED_BREAKS] as const).map((mode) => (
                  <option key={mode} value={mode}>
                    {tFeeds(mode)}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-ink btn-sm" data-testid="feed-apply">
              {t("feed.apply")}
            </button>
          </form>
          <p className="t-small">
            <Link href="/lab/feeds" className="link">
              {t("feed.more")}
            </Link>
          </p>
        </Tile>
      </div>
      <Playbook />
    </LabShell>
  );
}
