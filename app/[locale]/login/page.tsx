import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthField, AuthForm, SubmitButton } from "@/components/forms/AuthForm";
import { Stitch } from "@/components/ornaments/Stitch";
import { authErrorMessages } from "@/lib/auth/messages";
import { authNext, withNext } from "@/lib/auth/routes";
import { currentCustomer } from "@/lib/auth/session";
import { loadFixtures } from "@/lib/fixtures/load";
import { errorsFromParams } from "@/lib/http/form";
import { toLocale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "auth.login" });
  return { title: t("title"), other: NOINDEX };
}

/** /login — e-mail or phone with a password, and the test personas (docs/04 §5). */
export default async function LoginPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const query = await searchParams;
  const next = authNext(query.next);
  if (await currentCustomer()) redirect(next);
  const t = await getTranslations("auth");
  const fixtures = loadFixtures();
  const personas = fixtures.customers.customers.filter((c) => !c.is_admin);
  return (
    <div className="wrap auth-page auth-page-split">
      <section className="auth-card" aria-labelledby="login-title">
        <h1 id="login-title" className="t-h1">
          {t("login.title")}
        </h1>
        <Stitch />
        <p className="auth-lead">{t("login.lead")}</p>
        <AuthForm
          action="/api/auth/login"
          className="auth-form"
          errors={errorsFromParams(query)}
          messages={await authErrorMessages()}
        >
          <input type="hidden" name="next" value={next} />
          <AuthField
            name="identifier"
            label={t("fields.identifier")}
            autoComplete="username"
            inputMode="email"
            required
          />
          <AuthField
            name="password"
            label={t("fields.password")}
            type="password"
            autoComplete="current-password"
            required
          />
          <SubmitButton>{t("login.submit")}</SubmitButton>
        </AuthForm>
        <p className="auth-links">
          <Link href={localeHref("/forgot-password", locale)} className="link">
            {t("login.forgot")}
          </Link>
        </p>
        <p className="auth-links">
          {t("login.noAccount")}{" "}
          <Link href={localeHref(withNext("/signup", next), locale)} className="link">
            {t("login.signup")}
          </Link>
        </p>
      </section>

      <section className="auth-personas" aria-labelledby="personas-title">
        <h2 id="personas-title" className="t-h3">
          {t("personas.title")}
        </h2>
        <p className="t-small lab-muted">{t("personas.lead", { password: fixtures.customers.password })}</p>
        <ul className="persona-list">
          {personas.map((p) => (
            <li key={p.persona}>
              <form action="/api/auth/login" method="post">
                <input type="hidden" name="identifier" value={p.email ?? p.phone ?? ""} />
                <input type="hidden" name="password" value={fixtures.customers.password} />
                <input type="hidden" name="next" value={next} />
                <button type="submit" className="persona">
                  <span className="persona-name">
                    <span className="visually-hidden">{t("personas.loginAs")} </span>
                    {p.name}
                  </span>
                  <span className="persona-summary">{p.summary[locale]}</span>
                  <span className="persona-contact t-code">{p.email ?? p.phone}</span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
