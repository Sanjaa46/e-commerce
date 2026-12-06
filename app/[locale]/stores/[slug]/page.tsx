import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { Olzii } from "@/components/ornaments/Olzii";
import { Stitch } from "@/components/ornaments/Stitch";
import { OpenBadge } from "@/components/stores/OpenBadge";
import { loadFixtures } from "@/lib/fixtures/load";
import { toLocale } from "@/lib/i18n/config";
import { formatDate, formatPhone } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";
import { pageAlternates } from "@/lib/seo";
import { getServices, getStores } from "@/lib/stores/data";
import { hoursText } from "@/lib/stores/hours";

type Props = { params: Promise<{ locale: string; slug: string }> };

async function find(slug: string) {
  return (await getStores()).find((s) => s.slug === slug) ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  const locale = toLocale(raw);
  const store = await find(slug);
  if (!store) return {};
  return {
    title: locale === "en" ? store.nameEn : store.nameMn,
    description: locale === "en" ? store.addressEn : store.addressMn,
    alternates: pageAlternates(`/stores/${slug}`, locale),
  };
}

export default async function StorePage({ params }: Props) {
  const { locale: raw, slug } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const store = await find(slug);
  if (!store) notFound();
  const t = await getTranslations("storesPage");
  const s = await getTranslations("store");
  const services = (await getServices()).filter((svc) => store.services.includes(svc.slug));
  const today = new Date().toISOString().slice(0, 10);
  const closed = loadFixtures().calendar.closed.filter((c) => c.date >= today);
  const name = locale === "en" ? store.nameEn : store.nameMn;
  const address = locale === "en" ? store.addressEn : store.addressMn;
  return (
    <div className="wrap content-page">
      <Breadcrumbs crumbs={[{ label: t("title"), href: "/stores" }, { label: name }]} locale={locale} />
      <div className="content-grid">
        <header className="content-head">
          <h1 className="t-h1">{name}</h1>
          <Stitch />
          <OpenBadge hours={store.hours} closedDates={store.closedDates} />
          <p className="content-lede">{address}</p>
          <p>{hoursText(store.hours, locale)}</p>
          <p>
            {s("phone")}:{" "}
            <a className="link-stitch" href={`tel:+976${store.phone}`}>
              {formatPhone(store.phone)}
            </a>
          </p>
          {store.isPickup ? <p className="badge badge-ok store-pickup">{s("pickup")}</p> : null}
        </header>
        <article className="content-main prose-tal">
          <div className="map-placeholder" role="img" aria-label={t("mapNote", { address })}>
            <Olzii size={56} />
            <span>{address}</span>
          </div>
          <p>{locale === "en" ? store.noteEn : store.noteMn}</p>
          <h2>{t("services")}</h2>
          {services.length ? (
            <ul>
              {services.map((svc) => (
                <li key={svc.slug}>
                  <Link href={localeHref(`/services/${svc.slug}`, locale)}>
                    {locale === "en" ? svc.nameEn : svc.nameMn}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p>{t("noServices")}</p>
          )}
          {closed.length ? (
            <>
              <h2>{t("closed")}</h2>
              <ul>
                {closed.map((c) => (
                  <li key={c.date}>
                    {formatDate(new Date(`${c.date}T12:00:00+08:00`))} — {c.reason[locale]}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </article>
      </div>
    </div>
  );
}
