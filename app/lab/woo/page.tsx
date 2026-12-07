import { asc, desc, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { CopyButton } from "@/components/ui/CopyButton";
import { getDb } from "@/lib/db/client";
import { inboundCalls, outboundCalls, products } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/i18n/format";
import { takeReveal } from "@/lib/lab/reveal";
import { maskSecret } from "@/lib/lab/settings";
import { siteSecret } from "@/lib/lab/site-secrets";
import { siteUrl } from "@/lib/site";
import { WOO_TOPICS, wooWebhookTarget } from "@/lib/woo/webhooks";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("lab.woo");
  return { title: t("title") };
}

const ERRORS = ["url", "secret"];

/**
 * /lab/woo — the WooCommerce-compatible source (docs/03 §2.3): the shop address and
 * the read-only keys to enter in Voicollo (new keys shown once), where Voicollo wants
 * product webhooks, a test send (also with a wrong secret), and both logs.
 */
export default async function LabWooPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const db = getDb();
  const [t, key, secret, target, reads, deliveries, productList] = await Promise.all([
    getTranslations("lab.woo"),
    siteSecret("wooKey"),
    siteSecret("wooSecret"),
    wooWebhookTarget(),
    db
      .select()
      .from(inboundCalls)
      .where(eq(inboundCalls.channel, "woo"))
      .orderBy(desc(inboundCalls.id))
      .limit(20)
      .all(),
    db
      .select()
      .from(outboundCalls)
      .where(eq(outboundCalls.kind, "woo_webhook"))
      .orderBy(desc(outboundCalls.id))
      .limit(20)
      .all(),
    db
      .select({ id: products.id, sku: products.sku, name: products.nameMn })
      .from(products)
      .orderBy(asc(products.id))
      .all(),
  ]);
  const revealed = (() => {
    const value = takeReveal(params.reveal);
    return value ? (JSON.parse(value) as { key: string; secret: string }) : null;
  })();
  const shop = new URL(siteUrl()).origin;
  const error = params.error ? (ERRORS.includes(params.error) ? params.error : "invalid") : null;

  return (
    <LabShell active="woo">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        <p className="lab-muted prose-tal">{t("body")}</p>
        {params.saved ? (
          <p className="lab-flash" role="status">
            {t("saved")}
          </p>
        ) : null}
        {params.sent ? (
          <p className="lab-flash" role="status" data-testid="woo-sent" data-outcome={params.sent}>
            {t(
              `sent.${["sent", "no_url", "no_secret", "bad_url", "no_product"].includes(params.sent) ? params.sent : "failed"}`,
            )}
          </p>
        ) : null}
        {error ? (
          <p className="form-alert" role="alert">
            {t(`errors.${error}`)}
          </p>
        ) : null}
      </header>

      <div className="lab-grid">
        <section className="panel lab-card" id="keys" aria-labelledby="keys-title">
          <h2 id="keys-title" className="lab-card-title">
            {t("keys")}
          </h2>
          <div className="lab-origin">
            <p className="label" id="shop-label">
              {t("shop")}
            </p>
            <p className="lab-copy-row">
              <span className="t-code" data-testid="woo-shop" aria-labelledby="shop-label">
                {shop}
              </span>
              <CopyButton value={shop} what={t("shop")} copy={t("copy")} copied={t("copied")} />
            </p>
          </div>
          {revealed ? (
            <div className="lab-reveal" role="status" data-testid="woo-reveal">
              <p className="t-small">{t("revealNote")}</p>
              {(["key", "secret"] as const).map((k) => (
                <p key={k} className="lab-copy-row">
                  <span className="lab-muted">{t(k === "key" ? "consumerKey" : "consumerSecret")}:</span>
                  <span className="t-code" data-testid={`woo-${k}`}>
                    {revealed[k]}
                  </span>
                  <CopyButton
                    value={revealed[k]}
                    what={t(k === "key" ? "consumerKey" : "consumerSecret")}
                    copy={t("copy")}
                    copied={t("copied")}
                  />
                </p>
              ))}
            </div>
          ) : null}
          <dl className="lab-dl" data-testid="woo-keys-state">
            <dt>{t("consumerKey")}</dt>
            <dd className="t-code">
              {key.value ? `${t(`source.${key.source}`)} · ${maskSecret(key.value)}` : t("source.none")}
            </dd>
            <dt>{t("consumerSecret")}</dt>
            <dd className="t-code">
              {secret.value ? `${t(`source.${secret.source}`)} · ${maskSecret(secret.value)}` : t("source.none")}
            </dd>
          </dl>
          <form action="/api/lab/woo" method="post" className="lab-form">
            <input type="hidden" name="action" value="rotate_keys" />
            <button type="submit" className="btn btn-line btn-sm">
              {t("rotate")}
            </button>
          </form>
        </section>

        <section className="panel lab-card" id="webhooks" aria-labelledby="webhooks-title">
          <h2 id="webhooks-title" className="lab-card-title">
            {t("webhooks")}
          </h2>
          <p className="t-small">{t("webhooksNote")}</p>
          <form action="/api/lab/woo" method="post" className="lab-form-stack">
            <input type="hidden" name="action" value="webhook" />
            <div className="field">
              <label htmlFor="woo-url">{t("url")}</label>
              <input
                id="woo-url"
                name="url"
                className="input"
                inputMode="url"
                autoComplete="off"
                defaultValue={target.source === "lab" ? (target.url ?? "") : ""}
                placeholder={target.url ?? "https://api.voicollo.example/…/woocommerce/123"}
              />
            </div>
            <div className="field">
              <label htmlFor="woo-secret">{t("secret")}</label>
              <input
                id="woo-secret"
                name="secret"
                type="password"
                className="input"
                autoComplete="off"
                placeholder={maskSecret(target.secret ?? undefined) ?? ""}
                aria-describedby="woo-secret-hint"
              />
              <p id="woo-secret-hint" className="field-hint">
                {target.secret ? `${maskSecret(target.secret)} · ` : ""}
                {t("secretHint")}
              </p>
            </div>
            {target.secret ? (
              <label className="check">
                <input type="checkbox" name="clear_secret" value="1" /> <span>{t("clearSecret")}</span>
              </label>
            ) : null}
            <button type="submit" className="btn btn-ink btn-sm">
              {t("save")}
            </button>
          </form>
        </section>

        <section className="panel lab-card" aria-labelledby="send-title">
          <h2 id="send-title" className="lab-card-title">
            {t("send")}
          </h2>
          <form action="/api/lab/woo" method="post" className="lab-form-stack">
            <input type="hidden" name="action" value="send" />
            <div className="field">
              <label htmlFor="woo-product">{t("product")}</label>
              <select id="woo-product" name="product_id" className="select" defaultValue="3">
                {productList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} · {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="woo-topic">{t("topic")}</label>
              <select id="woo-topic" name="topic" className="select" defaultValue="product.updated">
                {WOO_TOPICS.map((topic) => (
                  <option key={topic} value={topic}>
                    {topic}
                  </option>
                ))}
              </select>
            </div>
            <label className="check">
              <input type="checkbox" name="wrong_secret" value="1" /> <span>{t("wrongSecret")}</span>
            </label>
            <button type="submit" className="btn btn-line btn-sm">
              {t("sendButton")}
            </button>
          </form>
        </section>
      </div>

      <section className="lab-section" id="deliveries" aria-labelledby="deliveries-title">
        <h2 id="deliveries-title" className="t-h3">
          {t("deliveries")}
        </h2>
        {deliveries.length === 0 ? (
          <p className="lab-muted">{t("none")}</p>
        ) : (
          <ul className="outbox-list">
            {deliveries.map((d) => (
              <li
                key={d.id}
                className="outbox-item"
                data-status={d.status ?? "none"}
                data-signature={d.signature ?? ""}
              >
                <p className="outbox-meta">
                  <span className="t-code">{formatDateTime(d.at)}</span> ·{" "}
                  <span className="t-code">{d.status ?? d.error ?? "—"}</span>
                  {d.durationMs !== null ? ` · ${d.durationMs} ms` : ""}
                  {d.signature ? ` · ${t(`signature.${d.signature === "wrong_secret" ? "wrong" : "signed"}`)}` : ""}
                </p>
                <p>{d.note}</p>
                <p className="t-small lab-muted t-code">{d.url}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="lab-section" aria-labelledby="reads-title">
        <h2 id="reads-title" className="t-h3">
          {t("reads")}
        </h2>
        {reads.length === 0 ? (
          <p className="lab-muted">{t("none")}</p>
        ) : (
          <ul className="outbox-list">
            {reads.map((c) => (
              <li key={c.id} className="outbox-item" data-status={c.status}>
                <p className="outbox-meta">
                  <span className="t-code">{formatDateTime(c.at)}</span> · <span className="t-code">{c.status}</span> ·{" "}
                  {c.durationMs} ms · {c.auth}
                  {c.note ? ` · ${c.note}` : ""}
                </p>
                <p className="t-code">
                  {c.path}
                  {c.query ? `?${c.query}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </LabShell>
  );
}
