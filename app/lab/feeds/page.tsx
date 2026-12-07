import { desc, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { CopyButton } from "@/components/ui/CopyButton";
import { getDb } from "@/lib/db/client";
import { inboundCalls } from "@/lib/db/schema";
import { FEEDS } from "@/lib/feeds/list";
import { FEED_BREAKS, feedBreak } from "@/lib/feeds/respond";
import { formatDateTime } from "@/lib/i18n/format";
import { takeReveal } from "@/lib/lab/reveal";
import { maskSecret } from "@/lib/lab/settings";
import { siteSecret } from "@/lib/lab/site-secrets";
import { absoluteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("lab.feeds");
  return { title: t("title") };
}

/**
 * /lab/feeds — every product feed of docs/03 §2.2 with the address to paste into
 * Voicollo and its last reads; the private feed's token (a new one is shown once);
 * and the switch that breaks /feeds/products.json on purpose.
 */
export default async function LabFeedsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const [t, token, mode, calls] = await Promise.all([
    getTranslations("lab.feeds"),
    siteSecret("feedToken"),
    feedBreak(),
    getDb()
      .select()
      .from(inboundCalls)
      .where(eq(inboundCalls.channel, "feed"))
      .orderBy(desc(inboundCalls.id))
      .limit(500)
      .all(),
  ]);
  const revealed = takeReveal(params.reveal);
  const last = new Map<string, (typeof calls)[number]>();
  const count = new Map<string, number>();
  for (const call of calls) {
    if (!last.has(call.path)) last.set(call.path, call);
    count.set(call.path, (count.get(call.path) ?? 0) + 1);
  }

  return (
    <LabShell active="feeds">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        <p className="lab-muted prose-tal">{t("body")}</p>
        {params.saved ? (
          <p className="lab-flash" role="status">
            {t("saved")}
          </p>
        ) : null}
      </header>

      <div className="lab-grid">
        <section className="panel lab-card" id="private" aria-labelledby="private-title">
          <h2 id="private-title" className="lab-card-title">
            {t("private")}
          </h2>
          <p className="t-small">{t("privateNote")}</p>
          {revealed ? (
            <div className="lab-reveal" role="status" data-testid="feed-token-reveal">
              <p className="t-small">{t("revealNote")}</p>
              <p className="lab-copy-row">
                <span className="t-code" data-testid="feed-token">
                  {revealed}
                </span>
                <CopyButton value={revealed} what={t("tokenLabel")} copy={t("copy")} copied={t("copied")} />
              </p>
            </div>
          ) : null}
          <p className="lab-status" data-testid="feed-token-state" data-source={token.source}>
            <span className="lab-light" data-tone={token.value ? "ok" : "idle"} aria-hidden="true" />
            <span className="t-code">X-Feed-Token</span> ·{" "}
            {token.value ? `${t(`source.${token.source}`)} · ${maskSecret(token.value)}` : t("source.none")}
          </p>
          <form action="/api/lab/feeds" method="post" className="lab-form">
            <input type="hidden" name="action" value="rotate" />
            <button type="submit" className="btn btn-line btn-sm">
              {t("rotate")}
            </button>
          </form>
        </section>

        <section className="panel lab-card" aria-labelledby="break-title">
          <h2 id="break-title" className="lab-card-title">
            {t("break")}
          </h2>
          <p className="t-small">{t("breakNote")}</p>
          <form action="/api/lab/feeds" method="post" className="lab-form-stack">
            <input type="hidden" name="action" value="break" />
            <fieldset className="lab-switches">
              <legend className="visually-hidden">{t("break")}</legend>
              {(["", ...FEED_BREAKS] as const).map((m) => (
                <label key={m || "none"} className="check">
                  <input type="radio" name="mode" value={m} defaultChecked={(mode ?? "") === m} />{" "}
                  <span>{t(`breaks.${m || "none"}`)}</span>
                </label>
              ))}
            </fieldset>
            <button type="submit" className="btn btn-line btn-sm">
              {t("save")}
            </button>
          </form>
        </section>
      </div>

      <section className="lab-section" aria-labelledby="feeds-title">
        <h2 id="feeds-title" className="t-h3">
          {t("feeds")}
        </h2>
        <ul className="lab-feed-list">
          {FEEDS.map((feed) => {
            const url = absoluteUrl(feed.path);
            const read = last.get(feed.path);
            return (
              <li key={feed.path} className="lab-feed" data-path={feed.path}>
                <p className="lab-copy-row">
                  <a href={feed.path} className="link t-code" target="_blank" rel="noopener">
                    {url}
                  </a>
                  <CopyButton value={url} what={feed.path} copy={t("copy")} copied={t("copied")} />
                </p>
                <p className="t-small">
                  <span className="lab-muted">{feed.format}</span> · {t(`purpose.${feed.key}`)}
                  {feed.path === "/feeds/products.json" && mode ? (
                    <strong className="lab-broken"> · {t(`breaks.${mode}`)}</strong>
                  ) : null}
                </p>
                <p className="t-small lab-muted" data-testid="feed-last-read">
                  {read
                    ? t("lastRead", {
                        at: formatDateTime(read.at),
                        status: read.status,
                        ms: read.durationMs,
                        count: count.get(feed.path) ?? 0,
                      })
                    : t("neverRead")}
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="lab-section" aria-labelledby="reads-title">
        <h2 id="reads-title" className="t-h3">
          {t("reads")}
        </h2>
        {calls.length === 0 ? (
          <p className="lab-muted">{t("noReads")}</p>
        ) : (
          <ul className="outbox-list">
            {calls.slice(0, 20).map((c) => (
              <li key={c.id} className="outbox-item" data-status={c.status}>
                <p className="outbox-meta">
                  <span className="t-code">{formatDateTime(c.at)}</span> · <span className="t-code">{c.status}</span> ·{" "}
                  {c.durationMs} ms{c.auth ? ` · ${c.auth}` : ""}
                  {c.note ? ` · ${c.note}` : ""}
                </p>
                <p className="t-code">{c.path}</p>
                {c.userAgent ? <p className="t-small lab-muted">{c.userAgent}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </LabShell>
  );
}
