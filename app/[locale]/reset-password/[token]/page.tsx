import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthField, AuthForm, SubmitButton } from "@/components/forms/AuthForm";
import { Stitch } from "@/components/ornaments/Stitch";
import { authErrorMessages } from "@/lib/auth/messages";
import { findResetToken, RESET_TTL_MINUTES } from "@/lib/auth/reset";
import { errorsFromParams } from "@/lib/http/form";
import { toLocale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "auth.reset" });
  // The token is a secret: the page must not be cached or indexed, and the referrer stays home.
  return { title: t("title"), other: NOINDEX, referrer: "no-referrer" };
}

export default async function ResetPasswordPage({ params, searchParams }: Props) {
  const { locale: raw, token } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const t = await getTranslations("auth");
  const found = await findResetToken(token);
  return (
    <div className="wrap auth-page">
      <section className="auth-card" aria-labelledby="reset-title">
        <h1 id="reset-title" className="t-h1">
          {found ? t("reset.title") : t("reset.expiredTitle")}
        </h1>
        <Stitch />
        {found ? (
          <>
            <p className="auth-lead">{t("reset.lead", { name: found.name })}</p>
            <AuthForm
              action="/api/auth/reset"
              className="auth-form"
              errors={errorsFromParams(await searchParams)}
              messages={await authErrorMessages()}
            >
              <input type="hidden" name="token" value={token} />
              <AuthField
                name="password"
                label={t("fields.newPassword")}
                hint={t("fields.passwordHint")}
                type="password"
                autoComplete="new-password"
                required
              />
              <SubmitButton>{t("reset.submit")}</SubmitButton>
            </AuthForm>
          </>
        ) : (
          <>
            <p className="auth-lead">{t("reset.expired", { minutes: RESET_TTL_MINUTES })}</p>
            <p className="auth-links">
              <Link href={localeHref("/forgot-password", locale)} className="btn btn-line">
                {t("reset.again")}
              </Link>
            </p>
          </>
        )}
      </section>
    </div>
  );
}
