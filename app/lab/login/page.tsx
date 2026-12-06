import { getTranslations } from "next-intl/server";
import { Stitch } from "@/components/ornaments/Stitch";
import { safeNext } from "@/lib/http/request";

export async function generateMetadata() {
  const t = await getTranslations("lab.login");
  return { title: t("title") };
}

export default async function LabLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = await getTranslations("lab.login");
  const params = await searchParams;
  const next = safeNext(params.next, ["/lab", "/admin"], "/lab");
  const failed = params.error === "1";
  return (
    <main id="main" className="lab-login">
      <form action="/api/lab/login" method="post" className="panel lab-login-card">
        <p className="lab-brand">
          <span className="wordmark-mark" aria-hidden="true">
            ТАЛ
          </span>
          <span className="ribbon">ТУРШИЛТ</span>
        </p>
        <h1 className="t-h2">{t("title")}</h1>
        <Stitch />
        <p className="t-small lab-muted">{t("body")}</p>
        <input type="hidden" name="next" value={next} />
        <div className="field">
          <label htmlFor="passcode">{t("passcode")}</label>
          <input
            id="passcode"
            name="passcode"
            type="password"
            className="input"
            autoComplete="current-password"
            required
            autoFocus
            aria-invalid={failed || undefined}
            aria-describedby={failed ? "passcode-error" : undefined}
          />
          {failed ? (
            <p id="passcode-error" className="field-msg" role="alert">
              {t("error")}
            </p>
          ) : null}
        </div>
        <button type="submit" className="btn btn-ink btn-block">
          {t("submit")}
        </button>
      </form>
    </main>
  );
}
