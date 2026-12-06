import { asc, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { ProductCard } from "@/components/catalog/ProductCard";
import { StickyBuy } from "@/components/product/StickyBuy";
import { WishlistButton } from "@/components/product/WishlistButton";
import { isWishlisted } from "@/lib/account/wishlist";
import { currentCustomer } from "@/lib/auth/session";
import { Stitch } from "@/components/ornaments/Stitch";
import { BuyBox, type BuyVariant } from "@/components/product/BuyBox";
import { Gallery } from "@/components/product/Gallery";
import { ProductTabs } from "@/components/product/ProductTabs";
import { SizeChart } from "@/components/product/SizeChart";
import { SizeGuide } from "@/components/product/SizeGuide";
import {
  categoryTrail,
  getSnapshot,
  isListed,
  isSoldOut,
  priceRange,
  productBySlug,
  relatedProducts,
  type CatalogProduct,
} from "@/lib/catalog/data";
import { sizeLabel } from "@/lib/catalog/labels";
import { getDb } from "@/lib/db/client";
import { deliveryAreas, reviews, stores, storeStock } from "@/lib/db/schema";
import { loadFixtures } from "@/lib/fixtures/load";
import { toLocale, type Locale } from "@/lib/i18n/config";
import { formatDate } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX, pageAlternates } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";

type Props = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const pick = (
  p: CatalogProduct,
  field: "name" | "description" | "material" | "origin" | "care" | "deliveryNote" | "fit",
  locale: Locale,
) => (p[`${field}${locale === "en" ? "En" : "Mn"}` as keyof CatalogProduct] as string | null) ?? "";

function summary(text: string) {
  return text.length > 155 ? `${text.slice(0, 152).replace(/\s+\S*$/, "")}…` : text;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  const locale = toLocale(raw);
  const p = await productBySlug(slug);
  if (!p) return {};
  const snapshot = await getSnapshot();
  const name = pick(p, "name", locale);
  const description = summary(pick(p, "description", locale));
  const image = p.images[0];
  return {
    title: name,
    description,
    alternates: pageAlternates(`/product/${slug}`, locale),
    // og:type=product and the product:* tags are rendered by the page itself (docs/03 §1.4).
    openGraph: {
      title: name,
      description,
      url: absoluteUrl(localeHref(`/product/${slug}`, locale)),
      siteName: "ТАЛ",
      locale: locale === "en" ? "en_US" : "mn_MN",
      images: image
        ? [
            {
              url: absoluteUrl(image.path),
              width: 1600,
              height: 2000,
              alt: locale === "en" ? image.altEn : image.altMn,
            },
          ]
        : undefined,
    },
    // A product in a hidden category (Туршилт) is reachable by link but kept out of crawls.
    other: isListed(p, snapshot) ? undefined : NOINDEX,
  };
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { locale: raw, slug } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const p = await productBySlug(slug);
  if (!p) notFound();
  const t = await getTranslations("product");
  const customer = await currentCustomer();
  const db = getDb();
  const variantIds = p.variants.map((v) => v.id);
  const [stock, storeRows, areaRows, reviewRows, trail, related] = await Promise.all([
    variantIds.length
      ? db.select().from(storeStock).where(inArray(storeStock.variantId, variantIds))
      : Promise.resolve([]),
    db.select().from(stores).orderBy(asc(stores.sort)),
    db.select().from(deliveryAreas).orderBy(asc(deliveryAreas.sort)),
    db
      .select()
      .from(reviews)
      .where(inArray(reviews.productId, [p.id]))
      .orderBy(asc(reviews.createdAt)),
    categoryTrail(p.categorySlug),
    relatedProducts(p, locale),
  ]);
  const fixtures = loadFixtures();
  const query = await searchParams;
  const storeName = new Map(storeRows.map((s) => [s.slug, locale === "en" ? s.nameEn : s.nameMn]));

  const buyVariants: BuyVariant[] = p.variants.map((v) => ({
    id: v.id,
    sku: v.sku,
    size: v.size,
    sizeLabel: v.size ? sizeLabel(v.size, locale) : null,
    colorKey: v.colorKey,
    colorName: locale === "en" ? v.colorEn : v.colorMn,
    colorHex: v.colorHex,
    amountLabel: v.amountLabel,
    priceMnt: v.priceMnt ?? p.priceMnt,
    stock: v.stock,
    stores: stock
      .filter((s) => s.variantId === v.id)
      .map((s) => ({ name: storeName.get(s.storeSlug) ?? s.storeSlug, qty: s.qty })),
  }));
  const requestedSku = typeof query.sku === "string" ? query.sku : null;
  const initialVariant = p.variants.find((v) => v.sku === requestedSku) ?? null;
  const requestedColor = typeof query.color === "string" ? query.color.toUpperCase() : null;

  const name = pick(p, "name", locale);
  const description = pick(p, "description", locale);
  const images = p.images.map((img) => ({ path: img.path, alt: locale === "en" ? img.altEn : img.altMn }));
  const soldOut = isSoldOut(p);
  const range = priceRange(p);
  const url = absoluteUrl(localeHref(`/product/${p.slug}`, locale));
  const average = p.rating ? Math.round(p.rating.average * 10) / 10 : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description,
    sku: p.sku,
    brand: { "@type": "Brand", name: "ТАЛ" },
    category: trail.map((c) => (locale === "en" ? c.nameEn : c.nameMn)).join(" > "),
    image: p.images.map((img) => absoluteUrl(img.path)),
    url,
    material: pick(p, "material", locale),
    ...(p.rating
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: average,
            reviewCount: p.rating.count,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    offers: p.variants.map((v) => ({
      "@type": "Offer",
      sku: v.sku,
      name: [name, locale === "en" ? v.colorEn : v.colorMn, v.size ? sizeLabel(v.size, locale) : null, v.amountLabel]
        .filter(Boolean)
        .join(" · "),
      price: v.priceMnt ?? p.priceMnt,
      priceCurrency: "MNT",
      availability: v.stock === null || v.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      url: `${url}${url.includes("?") ? "&" : "?"}sku=${encodeURIComponent(v.sku)}`,
      seller: { "@type": "Organization", name: "ТАЛ" },
    })),
  };

  const fitLabel = { true: t("fitTrue"), small: t("fitSmall"), large: t("fitLarge") } as const;
  const specs = p.specs.map((s) => ({ name: s.name[locale], value: s.value[locale] }));
  const chart = p.sizeGuide === "none" ? null : p.sizeGuide;

  return (
    <>
      {/* docs/03 §1.4 — React hoists these into <head>, with property= as Open Graph requires. */}
      <meta property="og:type" content="product" />
      <meta property="product:price:amount" content={String(range.min)} />
      <meta property="product:price:currency" content="MNT" />
      <meta property="product:availability" content={soldOut ? "out of stock" : "in stock"} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      <div className="wrap product">
        <Breadcrumbs
          locale={locale}
          crumbs={[
            ...trail.map((c) => ({ label: locale === "en" ? c.nameEn : c.nameMn, href: `/catalog/${c.slug}` })),
            { label: name },
          ]}
        />
        <div className="product-layout">
          <Gallery images={images} />
          <div className="product-aside">
            <StickyBuy>
              <div className="product-top">
                <p className="eyebrow">{trail.map((c) => (locale === "en" ? c.nameEn : c.nameMn)).join(" · ")}</p>
                <WishlistButton
                  productId={p.id}
                  initial={customer ? await isWishlisted(customer.id, p.id) : null}
                  back={`/product/${slug}`}
                  loginHref={localeHref(`/login?next=${encodeURIComponent(`/product/${slug}`)}`, locale)}
                />
              </div>
              <h1 className="t-h1 product-name">{name}</h1>
              <BuyBox
                rating={
                  p.rating ? (
                    <p className="rating">
                      <span
                        className="stars"
                        style={{ ["--rating" as string]: String(p.rating.average) }}
                        role="img"
                        aria-label={t("ratingLabel", { average: average ?? 0 })}
                      />
                      <a href="#reviews" className="link-quiet">
                        {average} · {t("reviewsCount", { count: p.rating.count })}
                      </a>
                    </p>
                  ) : null
                }
                name={name}
                compareAtPriceMnt={p.compareAtPriceMnt}
                variants={buyVariants}
                initialVariantId={initialVariant?.id ?? null}
                initialColor={requestedColor}
                sizeGuide={Boolean(chart)}
                isGiftCard={p.categorySlug === "belgiin-kart"}
                delivery={{
                  areas: areaRows.map((a) => ({
                    id: a.id,
                    name: a.name,
                    nameEn: a.nameEn,
                    type: a.type,
                    feeMnt: a.feeMnt,
                    freeFromMnt: a.freeFromMnt,
                    eta: a.eta,
                    cashOnDelivery: a.cashOnDelivery,
                    storeSlug: a.storeSlug,
                    aliases: a.aliases,
                    label: locale === "en" ? a.nameEn : a.name,
                  })),
                  rules: { days: fixtures.delivery.rules.days, sameDayCutoff: fixtures.delivery.rules.same_day_cutoff },
                  closed: fixtures.calendar.closed.map((c) => c.date),
                }}
              />
            </StickyBuy>
          </div>
          <div className="product-details">
            <ProductTabs
              label={t("tabs.label")}
              tabs={[
                {
                  id: "description",
                  title: t("tabs.description"),
                  content: (
                    <div className="prose-tal">
                      <p>{description}</p>
                      {pick(p, "fit", locale) ? (
                        <p>
                          <strong>{t("fit")}:</strong> {pick(p, "fit", locale)}
                        </p>
                      ) : null}
                      <p className="t-small lab-muted">
                        {t("sku")}: <span className="t-code">{p.sku}</span>
                      </p>
                    </div>
                  ),
                },
                {
                  id: "material",
                  title: t("tabs.material"),
                  content: (
                    <dl className="spec-list">
                      {specs.map((s) => (
                        <div key={s.name}>
                          <dt>{s.name}</dt>
                          <dd>{s.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ),
                },
                { id: "care", title: t("tabs.care"), content: <p>{pick(p, "care", locale)}</p> },
                {
                  id: "delivery",
                  title: t("tabs.delivery"),
                  content: (
                    <div className="prose-tal">
                      <p>{pick(p, "deliveryNote", locale)}</p>
                      <p>{t("returns")}</p>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </div>

        {reviewRows.length > 0 ? (
          <section className="section reviews" id="reviews" aria-labelledby="reviews-title">
            <div className="section-title">
              <div>
                <h2 id="reviews-title" className="t-h2">
                  {t("reviews")}
                </h2>
                <Stitch />
              </div>
              {p.rating ? (
                <p className="rating rating-large">
                  <span
                    className="stars"
                    style={{ ["--rating" as string]: String(p.rating.average) }}
                    aria-hidden="true"
                  />
                  <span>
                    {t("ratingLabel", { average: average ?? 0 })} · {t("reviewsCount", { count: p.rating.count })}
                  </span>
                </p>
              ) : null}
            </div>
            <ul className="review-list">
              {reviewRows.map((r) => (
                <li key={r.id} className="review" lang={r.lang}>
                  <p className="review-head">
                    <span
                      className="stars stars-sm"
                      style={{ ["--rating" as string]: String(r.rating) }}
                      role="img"
                      aria-label={t("ratingLabel", { average: r.rating })}
                    />
                    <span className="review-author">{r.author}</span>
                    <span className="lab-muted">{formatDate(r.createdAt)}</span>
                  </p>
                  <p className="review-body">{r.body}</p>
                  {r.fit ? <p className="t-small lab-muted">{fitLabel[r.fit]}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {related.length > 0 ? (
          <section className="section" aria-labelledby="related-title">
            <div className="section-title">
              <div>
                <h2 id="related-title" className="t-h2">
                  {t("related")}
                </h2>
                <Stitch />
              </div>
            </div>
            <ul className="product-grid product-grid-4">
              {related.map((card) => (
                <li key={card.id}>
                  <ProductCard card={card} locale={locale} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      {chart ? (
        <SizeGuide title={t("sizeGuide")} closeLabel={t("closeZoom")}>
          <SizeChart chart={chart} locale={locale} />
        </SizeGuide>
      ) : null}
    </>
  );
}
