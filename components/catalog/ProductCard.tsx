import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { CardProduct } from "@/lib/catalog/data";
import type { Locale } from "@/lib/i18n/config";
import { formatMnt } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";

/** Measured card widths: 44vw on phones, 29vw on tablets, 21–24vw on desktop, 312 px from 1320 px up. */
export const CARD_SIZES = "(min-width: 1320px) 312px, (min-width: 1024px) 24vw, (min-width: 768px) 30vw, 44vw";

/** docs/02 §9: second image on hover, swatches, name, price/old price, badges. */
export async function ProductCard({
  card,
  locale,
  priority = false,
  headingLevel = 3,
}: {
  card: CardProduct;
  locale: Locale;
  /** true: preloaded, never lazy; "lcp": also fetched first — the page's largest picture. */
  priority?: boolean | "lcp";
  headingLevel?: 2 | 3;
}) {
  const t = await getTranslations("card");
  const [first, second] = card.images;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const price = formatMnt(card.priceMnt);
  const onSale = card.compareAtPriceMnt !== null && card.compareAtPriceMnt > card.priceMnt;
  const shown = card.swatches.slice(0, 5);
  return (
    <article className="card" data-sku={card.sku} data-soldout={card.soldOut ? "" : undefined}>
      <Link href={localeHref(`/product/${card.slug}`, locale)} className="card-link">
        <div className="card-media">
          {/* An absolutely placed wrapper: hiding it until the page has loaded (D-038)
              can never move the card. */}
          <span className="card-picture">
            {first ? (
              <Image
                src={first.path}
                alt={first.alt}
                fill
                sizes={CARD_SIZES}
                className="card-img card-img-a"
                priority={priority !== false}
                fetchPriority={priority === "lcp" ? "high" : undefined}
              />
            ) : null}
            {second ? (
              <Image
                src={second.path}
                alt=""
                aria-hidden="true"
                fill
                sizes={CARD_SIZES}
                className="card-img card-img-b"
              />
            ) : null}
          </span>
          {card.badges.length > 0 ? (
            <ul className="card-badges">
              {card.badges.map((b) => (
                <li key={b.kind} className={`badge badge-${b.kind}`}>
                  {t(`badge.${b.kind}`, { percent: b.percent ?? 0 })}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <Heading className="card-title">{card.name}</Heading>
        <p className="card-price">
          <span className={onSale ? "price price-sale" : "price"}>{card.fromPrice ? t("from", { price }) : price}</span>
          {onSale ? (
            <s className="price-old">
              <span className="visually-hidden">{t("oldPrice", { price: "" })}</span>
              {formatMnt(card.compareAtPriceMnt!)}
            </s>
          ) : null}
        </p>
      </Link>
      {shown.length > 0 ? (
        <ul className="card-swatches" aria-label={t("colors")}>
          {shown.map((s) => (
            <li key={s.key} className="dot" style={{ background: s.hex }} data-soldout={s.soldOut ? "" : undefined}>
              <span className="visually-hidden">{s.name}</span>
            </li>
          ))}
          {card.swatches.length > shown.length ? (
            <li className="card-swatches-more">{t("moreColors", { count: card.swatches.length - shown.length })}</li>
          ) : null}
        </ul>
      ) : null}
    </article>
  );
}

/** A listing's grid sits right under the page's h1, so its card titles are h2. */
export async function ProductGrid({
  cards,
  locale,
  eager = 0,
}: {
  cards: CardProduct[];
  locale: Locale;
  eager?: number;
}) {
  return (
    <ul className="product-grid">
      {cards.map((card, i) => (
        <li key={card.id}>
          <ProductCard
            card={card}
            locale={locale}
            headingLevel={2}
            priority={i === 0 && eager > 0 ? "lcp" : i < eager}
          />
        </li>
      ))}
    </ul>
  );
}
