import { desc } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { CopyButton } from "@/components/ui/CopyButton";
import { getDb } from "@/lib/db/client";
import { mailOutbox, smsOutbox } from "@/lib/db/schema";
import { formatDateTime, formatPhone } from "@/lib/i18n/format";
import { takeReveal } from "@/lib/lab/reveal";
import { maskSecret } from "@/lib/lab/settings";
import { siteSecret } from "@/lib/lab/site-secrets";
import { absoluteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("lab.outbox");
  return { title: t("title") };
}

/** /lab/outbox — what the shop would have sent: reset links, order e-mails, texts. */
export default async function OutboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const t = await getTranslations("lab.outbox");
  const db = getDb();
  const [mails, texts, smsKey, params] = await Promise.all([
    db.select().from(mailOutbox).orderBy(desc(mailOutbox.id)).limit(50).all(),
    db.select().from(smsOutbox).orderBy(desc(smsOutbox.id)).limit(50).all(),
    siteSecret("smsKey"),
    searchParams,
  ]);
  const revealed = takeReveal(params.reveal);
  const gateway = `${absoluteUrl("/api/mock-sms")}?to={to}&text={text}`;
  return (
    <LabShell active="outbox">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        <p className="lab-muted prose-tal">{t("body")}</p>
      </header>
      <section className="panel lab-card lab-gateway" id="gateway" aria-labelledby="gateway-title">
        <h2 id="gateway-title" className="lab-card-title">
          {t("gateway")}
        </h2>
        <p className="t-small">{t("gatewayNote")}</p>
        <p className="lab-copy-row">
          <span className="t-code" data-testid="sms-gateway">
            GET {gateway}
          </span>
          <CopyButton value={gateway} what={t("gateway")} copy={t("copy")} copied={t("copied")} />
        </p>
        {revealed ? (
          <div className="lab-reveal" role="status" data-testid="sms-key-reveal">
            <p className="t-small">{t("revealNote")}</p>
            <p className="lab-copy-row">
              <span className="t-code" data-testid="sms-key">
                {revealed}
              </span>
              <CopyButton value={revealed} what="X-SMS-Key" copy={t("copy")} copied={t("copied")} />
            </p>
          </div>
        ) : null}
        <p className="lab-status" data-testid="sms-key-state">
          <span className="lab-light" data-tone={smsKey.value ? "ok" : "idle"} aria-hidden="true" />
          <span className="t-code">X-SMS-Key</span> ·{" "}
          {smsKey.value ? `${t(`keySource.${smsKey.source}`)} · ${maskSecret(smsKey.value)}` : t("keySource.none")}
        </p>
        <form action="/api/lab/sms" method="post" className="lab-form">
          <button type="submit" className="btn btn-line btn-sm">
            {t("rotate")}
          </button>
        </form>
      </section>
      <section className="lab-section" aria-labelledby="mail-title">
        <h2 id="mail-title" className="t-h3">
          {t("mail")}
        </h2>
        {mails.length === 0 ? (
          <p className="lab-muted">{t("empty")}</p>
        ) : (
          <ul className="outbox-list">
            {mails.map((m) => (
              <li key={m.id} className="outbox-item" data-kind={m.kind}>
                <p className="outbox-meta">
                  <span className="t-code">{formatDateTime(m.at)}</span> · <span>{m.to}</span> ·{" "}
                  <span className="t-code">{m.kind}</span>
                </p>
                <p className="outbox-subject">{m.subject}</p>
                {m.link ? (
                  <p>
                    <a href={m.link} className="link outbox-link">
                      {t("open")}: {m.link}
                    </a>
                  </p>
                ) : null}
                <details>
                  <summary>{t("body_label")}</summary>
                  <pre className="outbox-body">{m.bodyText}</pre>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="lab-section" aria-labelledby="sms-title">
        <h2 id="sms-title" className="t-h3">
          {t("sms")}
        </h2>
        {texts.length === 0 ? (
          <p className="lab-muted">{t("empty")}</p>
        ) : (
          <ul className="outbox-list">
            {texts.map((s) => (
              <li key={s.id} className="outbox-item" data-kind={s.source}>
                <p className="outbox-meta">
                  <span className="t-code">{formatDateTime(s.at)}</span> · <span>{formatPhone(s.to)}</span> ·{" "}
                  <span className="t-code">{s.source}</span>
                </p>
                <p className="outbox-body">{s.text}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </LabShell>
  );
}
