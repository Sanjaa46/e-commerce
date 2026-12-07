import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { formatDateTime } from "@/lib/i18n/format";
import { CHAT_SOURCE, chatVisitStats } from "@/lib/lab/visits";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("lab.analytics");
  return { title: t("title") };
}

const TEST_LINK = `/product/noolooran-tsamts-classic?utm_source=${CHAT_SOURCE}&utm_medium=web&utm_campaign=lab-test`;

/**
 * /lab/analytics — chat → site traffic (docs/03 §9, playbook K-03): visits that came
 * through the chat's «Үзэх» button, counted by the middleware from their utm tags.
 */
export default async function LabAnalyticsPage() {
  const [t, stats] = await Promise.all([getTranslations("lab.analytics"), chatVisitStats()]);
  return (
    <LabShell active="analytics">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        <p className="lab-muted prose-tal">{t("intro")}</p>
      </header>

      <section className="panel lab-card lab-band" aria-labelledby="totals-title">
        <h2 id="totals-title" className="lab-card-title">
          utm_source={CHAT_SOURCE}
        </h2>
        <dl className="lab-counts" data-testid="chat-visits">
          <div>
            <dt>{t("total")}</dt>
            <dd data-testid="visits-total">{stats.total}</dd>
          </div>
          <div>
            <dt>{t("day")}</dt>
            <dd>{stats.day}</dd>
          </div>
          <div>
            <dt>{t("week")}</dt>
            <dd>{stats.week}</dd>
          </div>
        </dl>
        <p className="t-small lab-muted">
          {t("tryIt")}{" "}
          <Link href={TEST_LINK} className="link t-code lab-break" data-testid="test-link">
            {TEST_LINK}
          </Link>
        </p>
      </section>

      {stats.total === 0 ? (
        <p className="lab-muted" data-testid="visits-none">
          {t("none")}
        </p>
      ) : (
        <div className="lab-grid">
          <section className="panel lab-card" aria-labelledby="medium-title">
            <h2 id="medium-title" className="lab-card-title">
              {t("byMedium")}
            </h2>
            <table className="admin-table" data-testid="by-medium">
              <thead>
                <tr>
                  <th scope="col">{t("medium")}</th>
                  <th scope="col" className="num">
                    {t("visits")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {stats.byMedium.map((row) => (
                  <tr key={row.medium ?? "—"}>
                    <td className="t-code">{row.medium ?? t("noMedium")}</td>
                    <td className="num">{row.n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="panel lab-card" aria-labelledby="path-title">
            <h2 id="path-title" className="lab-card-title">
              {t("byPath")}
            </h2>
            <table className="admin-table" data-testid="by-path">
              <thead>
                <tr>
                  <th scope="col">{t("path")}</th>
                  <th scope="col" className="num">
                    {t("visits")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {stats.byPath.map((row) => (
                  <tr key={row.path}>
                    <td className="t-code lab-break">{row.path}</td>
                    <td className="num">{row.n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {stats.recent.length ? (
        <div className="lab-section">
          <h2 id="recent-title" className="t-h3">
            {t("recent")}
          </h2>
          <div className="admin-table-wrap" role="region" aria-labelledby="recent-title" tabIndex={0}>
            <table className="admin-table" data-testid="recent-visits">
              <thead>
                <tr>
                  <th scope="col">{t("when")}</th>
                  <th scope="col">{t("path")}</th>
                  <th scope="col">{t("medium")}</th>
                  <th scope="col">{t("campaign")}</th>
                </tr>
              </thead>
              <tbody>
                {stats.recent.map((v) => (
                  <tr key={v.id}>
                    <td className="t-code">{formatDateTime(v.at)}</td>
                    <td className="t-code">{v.path}</td>
                    <td className="t-code">{v.utmMedium ?? "—"}</td>
                    <td className="t-code">{v.utmCampaign ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {stats.otherSources.length ? (
        <section className="lab-section" aria-labelledby="other-title">
          <h2 id="other-title" className="t-h3">
            {t("otherSources")}
          </h2>
          <ul className="lab-mini-list">
            {stats.otherSources.map((s) => (
              <li key={s.source ?? "—"}>
                <span className="t-code">{s.source}</span> · {s.n}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </LabShell>
  );
}
