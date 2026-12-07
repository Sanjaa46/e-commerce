import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { formatDateTime } from "@/lib/i18n/format";
import { LAB_SETTING, labSetting } from "@/lib/lab/settings";
import { publicApi } from "@/lib/voicollo/public-api";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("lab.reset");
  return { title: t("title") };
}

/** /lab/reset — back to the fixtures (docs/04), and the catalog pushed to Voicollo again. */
export default async function LabResetPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const [t, resetAt, api] = await Promise.all([
    getTranslations("lab.reset"),
    labSetting(LAB_SETTING.dataResetAt),
    publicApi(),
  ]);
  const canPush = Boolean(api.base && api.key);
  return (
    <LabShell active="reset">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        {params.reset === "done" ? (
          <p className="lab-flash" role="status" data-testid="reset-done">
            {t("done", {
              products: params.products ?? "?",
              variants: params.variants ?? "?",
              orders: params.orders ?? "?",
            })}{" "}
            {params.push === "started" ? (
              <>
                {t("pushStarted")}{" "}
                <Link href="/admin/sync" className="link">
                  /admin/sync
                </Link>
              </>
            ) : null}
          </p>
        ) : null}
      </header>

      <section className="panel lab-card lab-band" aria-labelledby="reset-title">
        <h2 id="reset-title" className="lab-card-title">
          {t("what")}
        </h2>
        <ul className="lab-mini-list">
          <li>{t("restores")}</li>
          <li>{t("keeps")}</li>
          <li>{t("logs")}</li>
        </ul>
        <p className="t-small lab-muted">
          {t("last")}: {resetAt ? formatDateTime(resetAt) : t("never")}
        </p>
        <form action="/api/lab/reset" method="post" className="lab-form">
          <label className="check">
            <input type="checkbox" name="logs" value="1" /> <span>{t("clearLogs")}</span>
          </label>
          <label className="check">
            <input type="checkbox" name="push" value="1" defaultChecked={canPush} disabled={!canPush} />{" "}
            <span>{canPush ? t("push") : t("pushOff")}</span>
          </label>
          <button type="submit" className="btn btn-ink btn-sm" data-testid="reset-data">
            {t("go")}
          </button>
        </form>
      </section>
    </LabShell>
  );
}
