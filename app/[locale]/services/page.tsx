import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { Stitch } from "@/components/ornaments/Stitch";
import { ChatButton } from "@/components/voicollo/ChatButton";
import { toLocale } from "@/lib/i18n/config";
import { formatMnt } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";
import { pageAlternates } from "@/lib/seo";
import { getServices } from "@/lib/stores/data";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "services" });
  return { title: t("title"), description: t("intro"), alternates: pageAlternates("/services", locale) };
}

/** Bookable services; «Цаг захиалах» opens the widget, where bookings live (docs/03 §1.3, rule R7). */
export default async function ServicesPage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("services");
  const s = await getTranslations("store");
  const list = await getServices();
  return (
    <div className="wrap content-page">
      <Breadcrumbs crumbs={[{ label: t("title") }]} locale={locale} />
      <header className="listing-head">
        <div>
          <h1 className="t-h1">{t("title")}</h1>
          <Stitch />
          <p className="listing-description">{t("intro")}</p>
        </div>
        <ChatButton label={t("book")} className="btn btn-ink" />
      </header>
      <ul className="service-list">
        {list.map((svc) => (
          <li key={svc.slug} className="service-item">
            <div>
              <h2 className="t-h2">
                <Link href={localeHref(`/services/${svc.slug}`, locale)} className="link-quiet">
                  {locale === "en" ? svc.nameEn : svc.nameMn}
                </Link>
              </h2>
              <p className="lab-muted">{locale === "en" ? svc.summaryEn : svc.summaryMn}</p>
            </div>
            <dl className="service-facts">
              <div>
                <dt>{t("duration")}</dt>
                <dd>{s("minutes", { minutes: svc.minutes })}</dd>
              </div>
              <div>
                <dt>{t("price")}</dt>
                <dd className="price">{svc.priceMnt === 0 ? t("free") : formatMnt(svc.priceMnt)}</dd>
              </div>
            </dl>
            <ChatButton label={t("book")} className="btn btn-line btn-sm" />
          </li>
        ))}
      </ul>
      <p className="t-small lab-muted service-rules">{t("rules")}</p>
    </div>
  );
}
