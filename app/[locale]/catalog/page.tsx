import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListingPage } from "@/components/catalog/ListingPage";
import { visibleCategories } from "@/lib/catalog/data";
import type { Params } from "@/lib/catalog/params";
import { toLocale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { pageAlternates } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Params> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "catalog" });
  return { title: t("all"), alternates: pageAlternates("/catalog", locale) };
}

export default async function CatalogPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("catalog");
  const categories = (await visibleCategories()).filter((c) => !c.parentSlug);
  return (
    <ListingPage
      locale={locale}
      basePath="/catalog"
      params={await searchParams}
      scope={{}}
      title={t("all")}
      crumbs={[{ label: t("all") }]}
      categoryLinks={categories.map((c) => ({
        href: localeHref(`/catalog/${c.slug}`, locale),
        label: locale === "en" ? c.nameEn : c.nameMn,
      }))}
    />
  );
}
