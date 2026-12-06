import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CartContents } from "@/components/cart/CartContents";
import { Stitch } from "@/components/ornaments/Stitch";
import { toLocale } from "@/lib/i18n/config";
import { NOINDEX } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "cart" });
  return { title: t("title"), other: NOINDEX };
}

/** /cart — Voicollo's cart rules (R2) read cart_value here (docs/03 §1.5). */
export default async function CartPage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("cart");
  return (
    <div className="wrap cart-page">
      <header className="listing-head">
        <div>
          <h1 className="t-h1">{t("title")}</h1>
          <Stitch />
        </div>
      </header>
      <CartContents locale={locale} variant="page" />
    </div>
  );
}
