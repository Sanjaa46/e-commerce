import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListingPage } from "@/components/catalog/ListingPage";
import type { Params } from "@/lib/catalog/params";
import { toLocale } from "@/lib/i18n/config";
import { pageAlternates } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Params> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "catalog" });
  return { title: t("sale"), description: t("saleDescription"), alternates: pageAlternates("/sale", locale) };
}

/** Proactive rule R6 watches scroll depth here (docs/03 §1.5). */
export default async function SalePage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("catalog");
  return (
    <ListingPage
      locale={locale}
      basePath="/sale"
      params={await searchParams}
      scope={{ sale: true }}
      title={t("sale")}
      description={t("saleDescription")}
      crumbs={[{ label: t("sale") }]}
      showSaleFilter={false}
    />
  );
}
