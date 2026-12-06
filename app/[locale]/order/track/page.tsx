import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { OrderView } from "@/components/account/OrderView";
import { AuthField, AuthForm, SubmitButton } from "@/components/forms/AuthForm";
import { Stitch } from "@/components/ornaments/Stitch";
import { orderByNumber } from "@/lib/account/orders";
import { currentCustomer } from "@/lib/auth/session";
import { findVisibleOrder } from "@/lib/checkout/access";
import { errorsFromParams } from "@/lib/http/form";
import { toLocale } from "@/lib/i18n/config";
import { formMessages } from "@/lib/i18n/form-messages";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "track" });
  return { title: t("title"), other: NOINDEX };
}

/**
 * /order/track — an order by its number and the phone it was placed with, the same
 * question the Voicollo order-status tool asks (docs/01 §6). The form posts (so the
 * phone never sits in a URL); a match lets this browser see the order, shown below.
 */
export default async function TrackPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const query = await searchParams;
  const asked = typeof query.number === "string" ? query.number.trim().toUpperCase() : "";
  const [t, messages, customer, visible] = await Promise.all([
    getTranslations("track"),
    formMessages("track"),
    currentCustomer(),
    asked ? findVisibleOrder(asked) : Promise.resolve(null),
  ]);
  const detail = visible ? await orderByNumber(visible.number) : null;

  return (
    <div className="wrap track-page">
      <section className="track-card" aria-labelledby="track-title">
        <h1 id="track-title" className="t-h1">
          {t("title")}
        </h1>
        <Stitch />
        <p className="auth-lead">{t("lead")}</p>
        <AuthForm
          action="/api/order/track"
          className="auth-form track-form"
          errors={errorsFromParams(query)}
          messages={messages}
        >
          <AuthField
            name="number"
            label={t("number")}
            hint={t("numberHint")}
            autoComplete="off"
            defaultValue={asked || undefined}
            required
          />
          <AuthField name="phone" label={t("phone")} type="tel" inputMode="tel" autoComplete="tel" required />
          <SubmitButton>{t("submit")}</SubmitButton>
        </AuthForm>
        {customer ? (
          <p className="t-small">
            {t.rich("account", {
              link: (chunks) => (
                <Link href={localeHref("/account/orders", locale)} className="link">
                  {chunks}
                </Link>
              ),
            })}
          </p>
        ) : null}
      </section>

      {detail ? (
        <section className="track-result" aria-labelledby="track-order">
          <h2 id="track-order" className="t-h2">
            {t("order", { number: detail.order.number })}
          </h2>
          <OrderView detail={detail} locale={locale} headingLevel={3} />
        </section>
      ) : null}
    </div>
  );
}
