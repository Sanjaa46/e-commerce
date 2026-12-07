import { desc } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { CopyButton } from "@/components/ui/CopyButton";
import { getDb } from "@/lib/db/client";
import { callbackRequests, toolCalls } from "@/lib/db/schema";
import { formatDateTime, formatPhone } from "@/lib/i18n/format";
import { takeReveal } from "@/lib/lab/reveal";
import { maskSecret } from "@/lib/lab/settings";
import { siteSecret } from "@/lib/lab/site-secrets";
import { absoluteUrl } from "@/lib/site";
import { TOOL_SWITCHES, TOOLS } from "@/lib/tools/catalog";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("lab.toolCalls");
  return { title: t("title") };
}

/**
 * /lab/tool-calls — the tools API as Voicollo calls it (docs/03 §4): the bearer token
 * (a new one shown once), each tool's setup to copy, the failure switches, every call
 * with its parameters, status and duration, and the callback requests made.
 */
export default async function LabToolCallsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const db = getDb();
  const [t, token, calls, callbacks] = await Promise.all([
    getTranslations("lab.toolCalls"),
    siteSecret("toolsToken"),
    db.select().from(toolCalls).orderBy(desc(toolCalls.id)).limit(50).all(),
    db.select().from(callbackRequests).orderBy(desc(callbackRequests.id)).limit(20).all(),
  ]);
  const revealed = takeReveal(params.reveal);
  const base = absoluteUrl("/api/tools/v1");

  return (
    <LabShell active="tools">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        <p className="lab-muted prose-tal">{t("body")}</p>
      </header>

      <div className="lab-grid">
        <section className="panel lab-card" id="token" aria-labelledby="token-title">
          <h2 id="token-title" className="lab-card-title">
            {t("token")}
          </h2>
          <p className="t-small">{t("tokenNote")}</p>
          {revealed ? (
            <div className="lab-reveal" role="status" data-testid="tools-token-reveal">
              <p className="t-small">{t("revealNote")}</p>
              <p className="lab-copy-row">
                <span className="t-code" data-testid="tools-token">
                  {revealed}
                </span>
                <CopyButton value={revealed} what={t("token")} copy={t("copy")} copied={t("copied")} />
              </p>
            </div>
          ) : null}
          <p className="lab-status" data-testid="tools-token-state">
            <span className="lab-light" data-tone={token.value ? "ok" : "idle"} aria-hidden="true" />
            <span className="t-code">Authorization: Bearer</span> ·{" "}
            {token.value ? `${t(`source.${token.source}`)} · ${maskSecret(token.value)}` : t("source.none")}
          </p>
          <form action="/api/lab/tools" method="post" className="lab-form">
            <button type="submit" className="btn btn-line btn-sm">
              {t("rotate")}
            </button>
          </form>
        </section>

        <section className="panel lab-card" aria-labelledby="switches-title">
          <h2 id="switches-title" className="lab-card-title">
            {t("switches")}
          </h2>
          <dl className="lab-dl">
            {TOOL_SWITCHES.map((s) => (
              <div key={s} className="lab-dl-row">
                <dt className="t-code">{s}</dt>
                <dd>{t(`switch.${s}`)}</dd>
              </div>
            ))}
            <div className="lab-dl-row">
              <dt>{t("wrongToken")}</dt>
              <dd>401</dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="lab-section" aria-labelledby="setup-title">
        <h2 id="setup-title" className="t-h3">
          {t("setup")}
        </h2>
        <p className="lab-copy-row">
          <span className="lab-muted">{t("base")}:</span>
          <span className="t-code" data-testid="tools-base">
            {base}
          </span>
          <CopyButton value={base} what={t("base")} copy={t("copy")} copied={t("copied")} />
        </p>
        <ul className="lab-feed-list">
          {TOOLS.map((tool) => (
            <li key={tool.name} className="lab-feed" data-tool={tool.name}>
              <p className="lab-copy-row">
                <span className="t-code">{tool.name}</span>
                <CopyButton value={tool.name} what={tool.name} copy={t("copy")} copied={t("copied")} />
              </p>
              <p className="t-code t-small">
                {tool.method} {base}
                {tool.path}
              </p>
              <p className="t-small">
                <span className="lab-muted">{t("params")}:</span> {tool.params}
              </p>
              <p className="t-small">
                <span className="lab-muted">{t("when")}</span> {tool.when}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="lab-section" aria-labelledby="calls-title">
        <h2 id="calls-title" className="t-h3">
          {t("calls")}
        </h2>
        {calls.length === 0 ? (
          <p className="lab-muted">{t("none")}</p>
        ) : (
          <ul className="outbox-list">
            {calls.map((c) => (
              <li key={c.id} className="outbox-item" data-tool={c.tool} data-status={c.status}>
                <p className="outbox-meta">
                  <span className="t-code">{formatDateTime(c.at)}</span> · <strong>{c.tool}</strong> ·{" "}
                  <span className="t-code">{c.status}</span> · {c.durationMs} ms · {c.responseBytes ?? 0} B · {c.auth}
                </p>
                <p className="t-code t-small">
                  {c.method} {c.path} {c.params && c.params !== "{}" ? c.params : ""}
                </p>
                {c.responsePreview ? (
                  <details>
                    <summary>{t("answer")}</summary>
                    <pre className="outbox-body">{c.responsePreview}</pre>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="lab-section" aria-labelledby="callbacks-title">
        <h2 id="callbacks-title" className="t-h3">
          {t("callbacks")}
        </h2>
        {callbacks.length === 0 ? (
          <p className="lab-muted">{t("none")}</p>
        ) : (
          <ul className="outbox-list">
            {callbacks.map((c) => (
              <li key={c.id} className="outbox-item">
                <p className="outbox-meta">
                  <span className="t-code">{formatDateTime(c.createdAt)}</span> ·{" "}
                  <span className="t-code">{c.ticket}</span> · {c.source}
                </p>
                <p>
                  {c.name} · {formatPhone(c.phone)}
                  {c.topic ? ` · ${c.topic}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </LabShell>
  );
}
