import { desc } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { getDb } from "@/lib/db/client";
import { mailOutbox, smsOutbox } from "@/lib/db/schema";
import { formatDateTime, formatPhone } from "@/lib/i18n/format";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("lab.outbox");
  return { title: t("title") };
}

/** /lab/outbox — what the shop would have sent: reset links, order e-mails, texts. */
export default async function OutboxPage() {
  const t = await getTranslations("lab.outbox");
  const db = getDb();
  const [mails, texts] = await Promise.all([
    db.select().from(mailOutbox).orderBy(desc(mailOutbox.id)).limit(50).all(),
    db.select().from(smsOutbox).orderBy(desc(smsOutbox.id)).limit(50).all(),
  ]);
  return (
    <LabShell active="outbox">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        <p className="lab-muted prose-tal">{t("body")}</p>
      </header>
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
