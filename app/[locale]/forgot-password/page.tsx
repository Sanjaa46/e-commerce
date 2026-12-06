import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthField, AuthForm, SubmitButton } from "@/components/forms/AuthForm";
import { Stitch } from "@/components/ornaments/Stitch";
import { authErrorMessages } from "@/lib/auth/messages";
import { RESET_TTL_MINUTES } from "@/lib/auth/reset";
import { errorsFromParams } from "@/lib/http/form";
import { toLocale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "auth.forgot" });
  return { title: t("title"), other: NOINDEX };
}

/** /forgot-password — the reset link goes to the mail (or SMS) outbox, shown in /lab. */
export default async function ForgotPasswordPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const query = await searchParams;
  const t = await getTranslations("auth");
  const sent = query.sent === "1";
  return (
    <div className="wrap auth-page">
      <section className="auth-card" aria-labelledby="forgot-title">
        <h1 id="forgot-title" className="t-h1">
          {sent ? t("forgot.sentTitle") : t("forgot.title")}
        </h1>
        <Stitch />
        {sent ? (
          <>
            <p className="auth-lead" role="status">
              {t("forgot.sent", { minutes: RESET_TTL_MINUTES })}
            </p>
            <p className="t-small lab-muted">{t("forgot.testNote")}</p>
            <p className="auth-links">
              <Link href={localeHref("/login", locale)} className="link">
                {t("login.title")}
              </Link>
            </p>
          </>
        ) : (
          <>
            <p className="auth-lead">{t("forgot.lead")}</p>
            <AuthForm
              action="/api/auth/forgot"
              className="auth-form"
              errors={errorsFromParams(query)}
              messages={await authErrorMessages()}
            >
              <AuthField
                name="identifier"
                label={t("fields.identifier")}
                autoComplete="username"
                inputMode="email"
                required
              />
              <SubmitButton>{t("forgot.submit")}</SubmitButton>
            </AuthForm>
          </>
        )}
      </section>
    </div>
  );
}
