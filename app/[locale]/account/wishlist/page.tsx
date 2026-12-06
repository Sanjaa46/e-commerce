import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProductCard } from "@/components/catalog/ProductCard";
import { Stitch } from "@/components/ornaments/Stitch";
import { requireCustomer } from "@/lib/account/guard";
import { wishlistProductIds } from "@/lib/account/wishlist";
import { getSnapshot, isListed, toCard } from "@/lib/catalog/data";
import { toLocale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "account.wishlist" });
  return { title: t("title"), other: NOINDEX };
}

/** /account/wishlist — saved products still on sale; ♡ on a product page adds to it. */
export default async function WishlistPage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const customer = await requireCustomer("/account/wishlist");
  const t = await getTranslations("account.wishlist");
  const [ids, snapshot] = await Promise.all([wishlistProductIds(customer.id), getSnapshot()]);
  const byId = new Map(snapshot.products.map((p) => [p.id, p]));
  const items = ids
    .map((id) => byId.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && isListed(p!, snapshot));
  return (
    <>
      <header className="account-head">
        <h1 className="t-h1">{t("title")}</h1>
        <Stitch />
      </header>
      {items.length === 0 ? (
        <p>
          {t("empty")}{" "}
          <Link href={localeHref("/catalog", locale)} className="link">
            {t("browse")}
          </Link>
        </p>
      ) : (
        <ul className="product-grid wishlist-grid">
          {items.map((p) => (
            <li key={p.id}>
              <ProductCard card={toCard(p, locale)} locale={locale} headingLevel={2} />
              <form action="/api/account/wishlist" method="post" className="wishlist-remove">
                <input type="hidden" name="productId" value={p.id} />
                <input type="hidden" name="action" value="remove" />
                <input type="hidden" name="back" value="/account/wishlist" />
                <button type="submit" className="btn btn-quiet btn-sm">
                  {t("remove")}
                  <span className="visually-hidden">: {toCard(p, locale).name}</span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
