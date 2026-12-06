import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthField, AuthForm, SubmitButton } from "@/components/forms/AuthForm";
import { Stitch } from "@/components/ornaments/Stitch";
import { authErrorMessages } from "@/lib/auth/messages";
import { authNext, withNext } from "@/lib/auth/routes";
import { currentCustomer } from "@/lib/auth/session";
import { errorsFromParams } from "@/lib/http/form";
import { toLocale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "auth.signup" });
  return { title: t("title"), other: NOINDEX };
}

export default async function SignupPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const query = await searchParams;
  const next = authNext(query.next, "/account?welcome=1");
  if (await currentCustomer()) redirect(next);
  const t = await getTranslations("auth");
  return (
    <div className="wrap auth-page">
      <section className="auth-card" aria-labelledby="signup-title">
        <h1 id="signup-title" className="t-h1">
          {t("signup.title")}
        </h1>
        <Stitch />
        <p className="auth-lead">{t("signup.lead")}</p>
        <AuthForm
          action="/api/auth/signup"
          className="auth-form"
          errors={errorsFromParams(query)}
          messages={await authErrorMessages()}
        >
          <input type="hidden" name="next" value={next} />
          <AuthField name="name" label={t("fields.name")} autoComplete="name" required />
          <AuthField
            name="phone"
            label={t("fields.phone")}
            hint={t("fields.phoneHint")}
            type="tel"
            autoComplete="tel-national"
            inputMode="tel"
            required
          />
          <AuthField name="email" label={t("fields.emailOptional")} type="email" autoComplete="email" />
          <AuthField
            name="password"
            label={t("fields.password")}
            hint={t("fields.passwordHint")}
            type="password"
            autoComplete="new-password"
            required
          />
          <label className="check">
            <input type="checkbox" name="marketing" />
            <span>{t("signup.marketing")}</span>
          </label>
          <SubmitButton>{t("signup.submit")}</SubmitButton>
        </AuthForm>
        <p className="auth-links">
          {t("signup.haveAccount")}{" "}
          <Link
            href={localeHref(withNext("/login", next === "/account?welcome=1" ? "/account" : next), locale)}
            className="link"
          >
            {t("login.title")}
          </Link>
        </p>
      </section>
    </div>
  );
}
