import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListingPage } from "@/components/catalog/ListingPage";
import type { Params } from "@/lib/catalog/params";
import { loadFixtures } from "@/lib/fixtures/load";
import { toLocale } from "@/lib/i18n/config";
import { pageAlternates } from "@/lib/seo";

type Props = { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<Params> };

function collection(slug: string) {
  return loadFixtures().collections.find((c) => c.slug === slug) ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  const locale = toLocale(raw);
  const c = collection(slug);
  if (!c) return {};
  return {
    title: c.name[locale],
    description: c.description[locale],
    alternates: pageAlternates(`/collections/${slug}`, locale),
  };
}

export default async function CollectionPage({ params, searchParams }: Props) {
  const { locale: raw, slug } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const c = collection(slug);
  if (!c) notFound();
  const t = await getTranslations("catalog");
  return (
    <ListingPage
      locale={locale}
      basePath={`/collections/${slug}`}
      params={await searchParams}
      scope={{ tag: c.tag }}
      title={c.name[locale]}
      eyebrow={t("collection")}
      description={c.description[locale]}
      crumbs={[{ label: c.name[locale] }]}
    />
  );
}
