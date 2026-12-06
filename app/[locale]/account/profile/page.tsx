import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthField, AuthForm, SelectField, SubmitButton } from "@/components/forms/AuthForm";
import { Stitch } from "@/components/ornaments/Stitch";
import { requireCustomer } from "@/lib/account/guard";
import { authErrorMessages } from "@/lib/auth/messages";
import { errorsFromParams } from "@/lib/http/form";
import { toLocale } from "@/lib/i18n/config";
import { NOINDEX } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "account.profile" });
  return { title: t("title"), other: NOINDEX };
}

/** /account/profile — contact details, marketing consent, language of messages, password. */
export default async function ProfilePage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const customer = await requireCustomer("/account/profile");
  const query = await searchParams;
  const t = await getTranslations("account.profile");
  const fields = await getTranslations("auth.fields");
  const errors = errorsFromParams(query);
  const messages = await authErrorMessages(["current.wrong"]);
  return (
    <>
      <header className="account-head">
        <h1 className="t-h1">{t("title")}</h1>
        <Stitch />
      </header>
      {query.saved === "profile" || query.saved === "password" ? (
        <p className="notice" role="status">
          {query.saved === "password" ? t("passwordSaved") : t("saved")}
        </p>
      ) : null}

      <section className="account-card" aria-labelledby="details-title">
        <h2 id="details-title" className="t-h3">
          {t("details")}
        </h2>
        <AuthForm
          action="/api/account/profile"
          className="auth-form"
          errors={query.section === "profile" ? errors : {}}
          messages={messages}
        >
          <AuthField name="name" label={fields("name")} autoComplete="name" defaultValue={customer.name} required />
          <AuthField
            name="phone"
            label={fields("phone")}
            hint={fields("phoneHint")}
            type="tel"
            autoComplete="tel-national"
            inputMode="tel"
            defaultValue={customer.phone ?? ""}
            required
          />
          <AuthField
            name="email"
            label={fields("emailOptional")}
            type="email"
            autoComplete="email"
            defaultValue={customer.email ?? ""}
          />
          <SelectField
            name="locale"
            label={t("locale")}
            hint={t("localeHint")}
            defaultValue={customer.preferredLocale}
            options={[
              { value: "mn", label: "Монгол" },
              { value: "en", label: "English" },
            ]}
          />
          <label className="check">
            <input type="checkbox" name="marketing" defaultChecked={customer.marketingConsent} />
            <span>{t("marketing")}</span>
          </label>
          <SubmitButton>{t("save")}</SubmitButton>
        </AuthForm>
      </section>

      <section className="account-card" aria-labelledby="password-title">
        <h2 id="password-title" className="t-h3">
          {t("password")}
        </h2>
        <AuthForm
          action="/api/account/password"
          className="auth-form"
          errors={query.section === "password" ? errors : {}}
          messages={messages}
        >
          <AuthField name="current" label={t("current")} type="password" autoComplete="current-password" required />
          <AuthField
            name="password"
            label={fields("newPassword")}
            hint={fields("passwordHint")}
            type="password"
            autoComplete="new-password"
            required
          />
          <p className="t-small lab-muted">{t("passwordNote")}</p>
          <SubmitButton>{t("changePassword")}</SubmitButton>
        </AuthForm>
      </section>
    </>
  );
}
