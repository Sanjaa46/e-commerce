import { desc, eq, like } from "drizzle-orm";
import { decodeJwt, decodeProtectedHeader, jwtVerify } from "jose";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { StatusLights } from "@/components/lab/StatusLights";
import { CopyButton } from "@/components/ui/CopyButton";
import { getDb } from "@/lib/db/client";
import { contextLogs, customers, outboundCalls } from "@/lib/db/schema";
import { openedAt } from "@/lib/http/request";
import { formatDateTime, formatMnt } from "@/lib/i18n/format";
import { LAB_SETTING, labSetting, maskSecret } from "@/lib/lab/settings";
import { labStatus } from "@/lib/lab/status";
import { siteAddress } from "@/lib/site";
import { voicolloWidgetUrl, widgetPlan } from "@/lib/voicollo/config";
import { identityFor, identitySecret, identitySwitches } from "@/lib/voicollo/identity";
import { publicApi, signupCreatesCustomer } from "@/lib/voicollo/public-api";
import { IDENTITY_SWITCHES } from "@/lib/voicollo/identity-claims";
import { DEFAULT_WIDGET_SRC } from "@/lib/voicollo/widget-src";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("lab.voicollo");
  return { title: t("title") };
}

const ERRORS = ["api_url", "widget_url", "widget_key", "identity_secret", "api_key"];

/** Whether Voicollo would accept the token: checked here with the same secret, HS256. */
async function verdict(
  token: string,
  secret: string | null,
): Promise<"ok" | "expired" | "bad_signature" | "unchecked"> {
  if (!secret) return "unchecked";
  try {
    await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ["HS256"] });
    return "ok";
  } catch (error) {
    return (error as { code?: string }).code === "ERR_JWT_EXPIRED" ? "expired" : "bad_signature";
  }
}

/**
 * /lab/voicollo — the widget's keys (docs/03 §10: set here or in .env, secrets shown
 * only by their last characters), the origin Voicollo must allow (§1.1), and the
 * identity token's test switches with a preview of what a persona's page would carry
 * (§1.2).
 */
export default async function LabVoicolloPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const db = getDb();
  const [t, params, plan, labApiUrl, labWidgetKey, secret, switches, lastContext, batbold, api, signup, apiCalls] =
    await Promise.all([
      getTranslations("lab.voicollo"),
      searchParams,
      widgetPlan(),
      labSetting(LAB_SETTING.voicolloApiUrl),
      labSetting(LAB_SETTING.voicolloWidgetKey),
      identitySecret(),
      identitySwitches(),
      db.select().from(contextLogs).orderBy(desc(contextLogs.id)).limit(1).get(),
      db.select().from(customers).where(eq(customers.persona, "batbold")).get(),
      publicApi(),
      signupCreatesCustomer(),
      db
        .select()
        .from(outboundCalls)
        .where(like(outboundCalls.kind, "public_api.%"))
        .orderBy(desc(outboundCalls.id))
        .limit(10)
        .all(),
    ]);
  const lastApi = apiCalls[0];
  const contextName = lastContext?.identity
    ? (await db.select({ name: customers.name }).from(customers).where(eq(customers.id, lastContext.identity)).get())
        ?.name
    : null;
  const site = siteAddress();
  const origin = new URL(site.url).origin;
  // The playbook's first check (docs/05): these green before any scenario — the address
  // Voicollo is given, then the widget, origin, identity secret, API key and webhook secret.
  const preflight = (await labStatus(site, openedAt(await headers()))).lights.filter((l) => l.key !== "lastWebhook");
  const envApiUrl = process.env.VOICOLLO_API_URL?.trim() || null;
  const widgetUrl = await voicolloWidgetUrl();
  const envWidgetUrl = process.env.VOICOLLO_WIDGET_URL?.trim() || null;
  const envWidgetKey = process.env.VOICOLLO_WIDGET_KEY?.trim() || null;
  const sample = batbold ? await identityFor(batbold, plan) : null;
  const check = sample?.token ? await verdict(sample.token, secret.value) : null;
  const error = params.error ? (ERRORS.includes(params.error) ? params.error : "invalid") : null;

  return (
    <LabShell active="voicollo">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        <p className="lab-muted prose-tal">{t("body")}</p>
        {params.saved ? (
          <p className="lab-flash" role="status">
            {t("saved")}
          </p>
        ) : null}
        {error ? (
          <p className="form-alert" role="alert">
            {t(`errors.${error}`)}
          </p>
        ) : null}
      </header>

      <section className="panel lab-card lab-band" aria-labelledby="preflight-title" data-testid="preflight">
        <h2 id="preflight-title" className="lab-card-title">
          {t("preflight")}
        </h2>
        <StatusLights lights={preflight} />
      </section>

      <div className="lab-grid">
        <section className="panel lab-card" aria-labelledby="widget-title">
          <h2 id="widget-title" className="lab-card-title">
            {t("widget")}
          </h2>
          <p className="lab-status" data-testid="voicollo-widget" data-state={plan.render ? plan.mode : "off"}>
            <span className="lab-light" data-tone={plan.render ? "ok" : "warn"} aria-hidden="true" />
            {plan.render ? t(`mode.${plan.mode}`) : t(`reason.${plan.reason}`)}
          </p>
          <dl className="lab-dl">
            <dt>{t("script")}</dt>
            <dd className="t-code" data-testid="widget-src">
              {plan.src}
            </dd>
            <dt>{t("key")}</dt>
            <dd className="t-code">{plan.render ? plan.key : "—"}</dd>
          </dl>
          <div className="lab-origin">
            <p className="label" id="origin-label">
              {t("origin")}
            </p>
            <p className="lab-copy-row">
              <span className="t-code" data-testid="origin" aria-labelledby="origin-label">
                {origin}
              </span>
              <CopyButton value={origin} what={t("origin")} copy={t("copy")} copied={t("copied")} />
            </p>
            <p className="t-small lab-muted">{t("originNote")}</p>
          </div>
        </section>

        <section className="panel lab-card" aria-labelledby="keys-title">
          <h2 id="keys-title" className="lab-card-title">
            {t("settings")}
          </h2>
          <form action="/api/lab/voicollo" method="post" className="lab-form lab-form-stack">
            <input type="hidden" name="action" value="settings" />
            <div className="field">
              <label htmlFor="api_url">{t("apiUrl")}</label>
              <input
                id="api_url"
                name="api_url"
                className="input"
                inputMode="url"
                autoComplete="off"
                defaultValue={labApiUrl ?? ""}
                placeholder={envApiUrl ?? "https://api.voicollo.example"}
                aria-describedby="api_url-source"
              />
              <p id="api_url-source" className="field-hint">
                {labApiUrl ? t("source.lab") : envApiUrl ? t("source.env") : t("source.none")} · {t("apiUrlHint")}
              </p>
            </div>
            <div className="field">
              <label htmlFor="widget_url">{t("widgetUrl")}</label>
              <input
                id="widget_url"
                name="widget_url"
                className="input"
                inputMode="url"
                autoComplete="off"
                defaultValue={widgetUrl.source === "lab" ? widgetUrl.url : ""}
                placeholder={envWidgetUrl ?? DEFAULT_WIDGET_SRC}
                aria-describedby="widget_url-source"
              />
              <p id="widget_url-source" className="field-hint" data-testid="widget-url-source">
                {t(`source.${widgetUrl.source}`)}
              </p>
            </div>
            <div className="field">
              <label htmlFor="widget_key">{t("widgetKey")}</label>
              <input
                id="widget_key"
                name="widget_key"
                className="input"
                autoComplete="off"
                defaultValue={labWidgetKey ?? ""}
                placeholder={envWidgetKey ?? "pk_live_…"}
                aria-describedby="widget_key-source"
              />
              <p id="widget_key-source" className="field-hint">
                {labWidgetKey ? t("source.lab") : envWidgetKey ? t("source.env") : t("source.none")}
              </p>
            </div>
            <div className="field">
              <label htmlFor="identity_secret">{t("identitySecret")}</label>
              <input
                id="identity_secret"
                name="identity_secret"
                type="password"
                className="input"
                autoComplete="off"
                placeholder={maskSecret(secret.value ?? undefined) ?? ""}
                aria-describedby="identity_secret-hint"
              />
              <p id="identity_secret-hint" className="field-hint" data-testid="secret-source">
                {t(`source.${secret.source}`)}
                {secret.value ? ` · ${maskSecret(secret.value)}` : ""} · {t("identitySecretHint")}
              </p>
            </div>
            {secret.source === "lab" ? (
              <label className="check">
                <input type="checkbox" name="clear_identity_secret" value="1" /> <span>{t("clearSecret")}</span>
              </label>
            ) : null}
            <div className="field">
              <label htmlFor="api_key">{t("apiKey")}</label>
              <input
                id="api_key"
                name="api_key"
                type="password"
                className="input"
                autoComplete="off"
                placeholder={maskSecret(api.key ?? undefined) ?? "cb_live_…"}
                aria-describedby="api_key-hint"
              />
              <p id="api_key-hint" className="field-hint" data-testid="api-key-source">
                {t(`source.${api.keySource}`)}
                {api.key ? ` · ${maskSecret(api.key)}` : ""} · {t("apiKeyHint")}
              </p>
            </div>
            {api.keySource === "lab" ? (
              <label className="check">
                <input type="checkbox" name="clear_api_key" value="1" /> <span>{t("clearApiKey")}</span>
              </label>
            ) : null}
            <button type="submit" className="btn btn-ink btn-sm">
              {t("save")}
            </button>
          </form>
        </section>

        <section className="panel lab-card" id="identity" aria-labelledby="identity-title">
          <h2 id="identity-title" className="lab-card-title">
            {t("identity")}
          </h2>
          <p className="t-small">{t("identityNote")}</p>
          <form action="/api/lab/voicollo" method="post" className="lab-form-stack">
            <input type="hidden" name="action" value="switches" />
            <fieldset className="lab-switches">
              <legend className="visually-hidden">{t("identity")}</legend>
              {IDENTITY_SWITCHES.map((s) => (
                <label key={s} className="check">
                  <input type="checkbox" name="switch" value={s} defaultChecked={switches.has(s)} />{" "}
                  <span>{t(`switch.${s}`)}</span>
                </label>
              ))}
            </fieldset>
            <button type="submit" className="btn btn-line btn-sm">
              {t("save")}
            </button>
          </form>
        </section>

        <section className="panel lab-card" aria-labelledby="preview-title">
          <h2 id="preview-title" className="lab-card-title">
            {t("preview")}
          </h2>
          {sample?.token ? (
            <>
              <p className="lab-status" data-testid="identity-verdict" data-verdict={check ?? "unchecked"}>
                <span
                  className="lab-light"
                  data-tone={check === "ok" ? "ok" : check === "unchecked" ? "idle" : "bad"}
                  aria-hidden="true"
                />
                {t(`verify.${check ?? "unchecked"}`)}
              </p>
              <p className="t-small lab-muted">
                {t(`signedWith.${sample.signedWith}`)} · {t("previewNote")}
              </p>
              <pre
                className="lab-json"
                data-testid="identity-preview"
                tabIndex={0}
                role="region"
                aria-label={t("previewJson")}
              >
                {JSON.stringify(
                  { header: decodeProtectedHeader(sample.token), payload: decodeJwt(sample.token) },
                  null,
                  2,
                )}
              </pre>
            </>
          ) : (
            <p className="lab-muted" data-testid="identity-preview-none">
              {t(`noToken.${sample?.token === null ? sample.reason : "anonymous"}`)}
            </p>
          )}
        </section>

        <section className="panel lab-card" id="public-api" aria-labelledby="api-title">
          <h2 id="api-title" className="lab-card-title">
            {t("publicApi")}
          </h2>
          <p
            className="lab-status"
            data-testid="api-state"
            data-ok={lastApi ? String(lastApi.status !== null && lastApi.status < 300) : "none"}
          >
            <span
              className="lab-light"
              data-tone={!lastApi ? "idle" : lastApi.status !== null && lastApi.status < 300 ? "ok" : "bad"}
              aria-hidden="true"
            />
            {lastApi
              ? t("apiLast", {
                  kind: lastApi.kind,
                  status: lastApi.status ?? lastApi.error ?? "—",
                  at: formatDateTime(lastApi.at),
                })
              : t("apiNone")}
          </p>
          <form action="/api/lab/voicollo" method="post" className="lab-form-stack">
            <input type="hidden" name="action" value="signup" />
            <label className="check">
              <input type="checkbox" name="signup_customers" value="1" defaultChecked={signup} />{" "}
              <span>{t("signupCustomers")}</span>
            </label>
            <button type="submit" className="btn btn-line btn-sm">
              {t("save")}
            </button>
          </form>
          {apiCalls.length ? (
            <ul className="lab-mini-list" data-testid="api-calls">
              {apiCalls.map((c) => (
                <li key={c.id}>
                  <span className="t-code">{formatDateTime(c.at)}</span> · {c.kind} · {c.method} ·{" "}
                  <strong>{c.status ?? c.error}</strong>
                  {c.durationMs !== null ? ` · ${c.durationMs} ms` : ""}
                  {c.note ? ` · ${c.note}` : ""}
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="panel lab-card" aria-labelledby="context-title">
          <h2 id="context-title" className="lab-card-title">
            {t("context")}
          </h2>
          {lastContext ? (
            <p className="lab-context" data-testid="voicollo-context">
              <span className="t-code">cart_value {formatMnt(lastContext.cartValue)}</span>
              <span>
                {" · "}
                {t("identityIs", { who: contextName ?? t("anonymous") })}
              </span>
              <span className="lab-muted">
                {" · "}
                {lastContext.path} · {formatDateTime(lastContext.at)}
              </span>
            </p>
          ) : (
            <p className="lab-muted">{t("contextNone")}</p>
          )}
        </section>
      </div>
    </LabShell>
  );
}
