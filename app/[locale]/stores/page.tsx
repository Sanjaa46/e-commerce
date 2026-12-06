import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { Stitch } from "@/components/ornaments/Stitch";
import { OpenBadge } from "@/components/stores/OpenBadge";
import { toLocale } from "@/lib/i18n/config";
import { formatPhone } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";
import { pageAlternates } from "@/lib/seo";
import { getStores } from "@/lib/stores/data";
import { hoursText } from "@/lib/stores/hours";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "storesPage" });
  return { title: t("title"), description: t("intro"), alternates: pageAlternates("/stores", locale) };
}

export default async function StoresPage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("storesPage");
  const s = await getTranslations("store");
  const list = await getStores();
  return (
    <div className="wrap content-page">
      <Breadcrumbs crumbs={[{ label: t("title") }]} locale={locale} />
      <header className="listing-head">
        <div>
          <h1 className="t-h1">{t("title")}</h1>
          <Stitch />
          <p className="listing-description">{t("intro")}</p>
        </div>
      </header>
      <ul className="store-grid">
        {list.map((store) => (
          <li key={store.slug}>
            <article className="store-card">
              <h2 className="t-h3">
                <Link href={localeHref(`/stores/${store.slug}`, locale)} className="link-quiet">
                  {locale === "en" ? store.nameEn : store.nameMn}
                </Link>
              </h2>
              <OpenBadge hours={store.hours} closedDates={store.closedDates} />
              <p className="store-address">{locale === "en" ? store.addressEn : store.addressMn}</p>
              <p className="store-hours">{hoursText(store.hours, locale)}</p>
              <p className="store-phone">
                {s("phone")}:{" "}
                <a className="link-stitch" href={`tel:+976${store.phone}`}>
                  {formatPhone(store.phone)}
                </a>
              </p>
              <p className="t-small">{locale === "en" ? store.noteEn : store.noteMn}</p>
              {store.isPickup ? <p className="badge badge-ok store-pickup">{s("pickup")}</p> : null}
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}
