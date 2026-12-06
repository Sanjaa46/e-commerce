import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ProductCard } from "@/components/catalog/ProductCard";
import { Stitch } from "@/components/ornaments/Stitch";
import { OpenBadge } from "@/components/stores/OpenBadge";
import { ChatButton } from "@/components/voicollo/ChatButton";
import { listProducts, productsBySkus } from "@/lib/catalog/data";
import { articles } from "@/lib/content/content";
import { loadFixtures } from "@/lib/fixtures/load";
import type { Locale } from "@/lib/i18n/config";
import { formatDate, formatMnt, formatPhone } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";
import { getServices, getStores } from "@/lib/stores/data";
import { hoursText } from "@/lib/stores/hours";

function SectionTitle({
  id,
  eyebrow,
  title,
  note,
  href,
  linkLabel,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  note?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="section-title">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h2 id={id} className="t-h2">
          {title}
        </h2>
        <Stitch />
      </div>
      {note ? <p className="section-note">{note}</p> : null}
      {href && linkLabel ? (
        <Link href={href} className="link-stitch section-link">
          {linkLabel} <ArrowRight size={16} weight="light" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

export async function NewArrivals({ locale }: { locale: Locale }) {
  const t = await getTranslations("home");
  const listing = await listProducts({ isNew: true, sort: "new" }, locale);
  if (listing.items.length === 0) return null;
  return (
    <section className="section wrap" aria-labelledby="new-title">
      <SectionTitle id="new-title" title={t("newIn")} href={localeHref("/new", locale)} linkLabel={t("viewAll")} />
      <ul className="product-grid product-grid-4">
        {listing.items.slice(0, 4).map((card) => (
          <li key={card.id}>
            <ProductCard card={card} locale={locale} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export async function CollectionFeature({ locale }: { locale: Locale }) {
  const t = await getTranslations("home");
  const c = loadFixtures().collections.find((x) => x.slug === "esgii-ger")!;
  return (
    <section className="section feature" aria-labelledby="feature-title">
      <div className="wrap feature-grid">
        <div className="feature-media">
          <div className="feature-main">
            <Image
              src="/media/products/TAL-H-RG-001-3.jpg"
              alt=""
              fill
              sizes="(min-width: 1024px) 58vw, 100vw"
              className="feature-img"
            />
          </div>
          <div className="feature-overlap">
            <Image
              src="/media/products/TAL-H-PL-001-1.jpg"
              alt=""
              fill
              sizes="(min-width: 1024px) 24vw, 40vw"
              className="feature-img"
            />
          </div>
        </div>
        <div className="feature-copy">
          <p className="eyebrow">{t("collection")}</p>
          <h2 id="feature-title" className="t-h1">
            {c.name[locale]}
          </h2>
          <Stitch />
          <p>{c.description[locale]}</p>
          <Link href={localeHref(`/collections/${c.slug}`, locale)} className="btn btn-ink">
            {t("collectionCta")}
          </Link>
        </div>
      </div>
    </section>
  );
}

export async function BestSellers({ locale }: { locale: Locale }) {
  const t = await getTranslations("home");
  const listing = await listProducts({ tag: "bestseller", sort: "featured" }, locale);
  return (
    <section className="section wrap" aria-labelledby="best-title">
      <SectionTitle
        id="best-title"
        title={t("bestsellers")}
        note={t("bestsellersNote")}
        href={localeHref("/catalog", locale)}
        linkLabel={t("viewAll")}
      />
      <ul className="product-grid product-grid-4">
        {listing.items.slice(0, 4).map((card) => (
          <li key={card.id}>
            <ProductCard card={card} locale={locale} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export async function ServicesStrip({ locale }: { locale: Locale }) {
  const t = await getTranslations("home");
  const s = await getTranslations("store");
  const list = await getServices();
  return (
    <section className="section services-strip" aria-labelledby="services-title">
      <div className="wrap">
        <SectionTitle id="services-title" title={t("services")} note={t("servicesNote")} />
        <ul className="service-row">
          {list.map((svc) => (
            <li key={svc.slug}>
              <Link href={localeHref(`/services/${svc.slug}`, locale)} className="service-card">
                <span className="service-name">{locale === "en" ? svc.nameEn : svc.nameMn}</span>
                <span className="service-meta">
                  {s("minutes", { minutes: svc.minutes })} · {svc.priceMnt === 0 ? s("free") : formatMnt(svc.priceMnt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="services-actions">
          <ChatButton label={t("book")} className="btn btn-ink" />
          <Link href={localeHref("/services", locale)} className="link-stitch">
            {t("services")}
          </Link>
        </div>
      </div>
    </section>
  );
}

export async function StoresStrip({ locale }: { locale: Locale }) {
  const t = await getTranslations("home");
  const s = await getTranslations("store");
  const list = await getStores();
  return (
    <section className="section wrap" aria-labelledby="stores-title">
      <SectionTitle
        id="stores-title"
        title={t("stores")}
        note={t("storesNote")}
        href={localeHref("/stores", locale)}
        linkLabel={t("viewAll")}
      />
      <ul className="store-grid">
        {list.map((store) => (
          <li key={store.slug}>
            <article className="store-card">
              <h3 className="t-h3">
                <Link href={localeHref(`/stores/${store.slug}`, locale)} className="link-quiet">
                  {locale === "en" ? store.nameEn : store.nameMn}
                </Link>
              </h3>
              <OpenBadge hours={store.hours} closedDates={store.closedDates} />
              <p className="store-address">{locale === "en" ? store.addressEn : store.addressMn}</p>
              <p className="store-hours">{hoursText(store.hours, locale)}</p>
              <p className="store-phone">
                {s("phone")}:{" "}
                <a className="link-stitch" href={`tel:+976${store.phone}`}>
                  {formatPhone(store.phone)}
                </a>
              </p>
              {store.isPickup ? <p className="badge badge-ok store-pickup">{s("pickup")}</p> : null}
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}

export async function GiftRow({ locale, skus }: { locale: Locale; skus: string[] }) {
  const cards = await productsBySkus(skus, locale);
  return (
    <ul className="product-grid product-grid-4">
      {cards.map((card) => (
        <li key={card.id}>
          <ProductCard card={card} locale={locale} />
        </li>
      ))}
    </ul>
  );
}

export async function JournalTeaser({ locale }: { locale: Locale }) {
  const t = await getTranslations("home");
  const j = await getTranslations("journal");
  const list = (await articles(locale)).slice(0, 2);
  if (list.length === 0) return null;
  return (
    <section className="section wrap" aria-labelledby="journal-title">
      <SectionTitle
        id="journal-title"
        title={t("journal")}
        note={j("intro")}
        href={localeHref("/journal", locale)}
        linkLabel={t("viewAll")}
      />
      <ul className="article-grid article-grid-2">
        {list.map((a) => (
          <li key={a.slug}>
            <Link href={localeHref(`/journal/${a.slug}`, locale)} className="article-card">
              {a.cover ? (
                <div className="article-media article-media-wide">
                  <Image src={a.cover} alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="feature-img" />
                </div>
              ) : null}
              <p className="eyebrow">
                {a.date ? formatDate(new Date(`${a.date}T12:00:00+08:00`)) : ""} ·{" "}
                {j("minutes", { minutes: a.minutes })}
              </p>
              <h3 className="article-title">{a.title}</h3>
              <p className="article-text">{a.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
