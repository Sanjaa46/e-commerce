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
  return { title: t("new"), description: t("newDescription"), alternates: pageAlternates("/new", locale) };
}

export default async function NewPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("catalog");
  const query = await searchParams;
  return (
    <ListingPage
      locale={locale}
      basePath="/new"
      params={{ sort: "new", ...query }}
      scope={{ isNew: true }}
      title={t("new")}
      description={t("newDescription")}
      crumbs={[{ label: t("new") }]}
    />
  );
}
