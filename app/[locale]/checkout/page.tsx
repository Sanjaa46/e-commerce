import { asc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { Stitch } from "@/components/ornaments/Stitch";
import { customerAddresses } from "@/lib/account/addresses";
import { withNext } from "@/lib/auth/routes";
import { currentCustomer } from "@/lib/auth/session";
import { readCart } from "@/lib/cart/cart";
import { FIELD_STEP } from "@/lib/checkout/place-order";
import { getDb } from "@/lib/db/client";
import { deliveryAreas, products, variants } from "@/lib/db/schema";
import { loadFixtures } from "@/lib/fixtures/load";
import { errorsFromParams } from "@/lib/http/form";
import { toLocale } from "@/lib/i18n/config";
import { formatPhone } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "checkout" });
  return { title: t("title"), other: NOINDEX };
}

/** /checkout — calm in buying (docs/02 §10.5): one column of steps beside the summary. */
export default async function CheckoutPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("checkout");
  const [cart, customer, query] = await Promise.all([readCart(locale), currentCustomer(), searchParams]);

  if (cart.lines.length === 0) {
    return (
      <div className="wrap checkout-page">
        <h1 className="t-h1">{t("title")}</h1>
        <Stitch />
        <p className="auth-lead">{t("empty")}</p>
        <Link href={localeHref("/catalog", locale)} className="btn btn-ink">
          {t("browse")}
        </Link>
      </div>
    );
  }

  const db = getDb();
  const [areaRows, saved, categories] = await Promise.all([
    db.select().from(deliveryAreas).orderBy(asc(deliveryAreas.sort)).all(),
    customer ? customerAddresses(customer.id) : Promise.resolve([]),
    db
      .select({ category: products.categorySlug })
      .from(variants)
      .innerJoin(products, eq(products.id, variants.productId))
      .where(
        inArray(
          variants.id,
          cart.lines.map((l) => l.variantId),
        ),
      )
      .all(),
  ]);
  const fixtures = loadFixtures();
  const messages = await getMessages();
  const pick = (k: string) => (messages as Record<string, unknown>)[k];

  return (
    <div className="wrap checkout-page">
      <h1 className="t-h1">{t("title")}</h1>
      <Stitch />
      <NextIntlClientProvider
        messages={{
          common: pick("common"),
          cart: pick("cart"),
          product: pick("product"),
          checkout: pick("checkout"),
        }}
      >
        <CheckoutForm
          locale={locale}
          customer={
            customer
              ? {
                  name: customer.name,
                  phone: customer.phone ? formatPhone(customer.phone) : "",
                  email: customer.email ?? "",
                }
              : null
          }
          addresses={saved.map((a) => ({
            id: a.id,
            label: a.label,
            areaId: a.areaId,
            areaLabel: locale === "en" ? a.areaNameEn : a.areaName,
            khoroo: a.khoroo,
            building: a.building,
            door: a.door,
            note: a.note,
            isDefault: a.isDefault,
          }))}
          areas={areaRows.map((a) => ({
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
          }))}
          rules={{ days: fixtures.delivery.rules.days, sameDayCutoff: fixtures.delivery.rules.same_day_cutoff }}
          closed={fixtures.calendar.closed.map((c) => c.date)}
          digitalOnly={categories.length > 0 && categories.every((c) => c.category === "belgiin-kart")}
          loginHref={localeHref(withNext("/login", "/checkout"), locale)}
          termsHref={localeHref("/legal/terms", locale)}
          initialErrors={errorsFromParams(query)}
          fieldStep={FIELD_STEP}
        />
      </NextIntlClientProvider>
    </div>
  );
}
