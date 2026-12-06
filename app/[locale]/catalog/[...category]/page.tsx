import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListingPage } from "@/components/catalog/ListingPage";
import { categoryTrail, visibleCategories } from "@/lib/catalog/data";
import type { Params } from "@/lib/catalog/params";
import { toLocale, type Locale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { pageAlternates } from "@/lib/seo";

type Props = { params: Promise<{ locale: string; category: string[] }>; searchParams: Promise<Params> };

async function resolve(segments: string[]) {
  const slug = segments.map((s) => decodeURIComponent(s)).join("/");
  const visible = await visibleCategories();
  const category = visible.find((c) => c.slug === slug);
  return category ? { slug, category, visible } : null;
}

const name = (c: { nameMn: string; nameEn: string }, locale: Locale) => (locale === "en" ? c.nameEn : c.nameMn);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: raw, category } = await params;
  const locale = toLocale(raw);
  const found = await resolve(category);
  if (!found) return {};
  const trail = await categoryTrail(found.slug);
  return {
    title: trail.map((c) => name(c, locale)).join(" · "),
    description: (locale === "en" ? found.category.descriptionEn : found.category.descriptionMn) ?? undefined,
    alternates: pageAlternates(`/catalog/${found.slug}`, locale),
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { locale: raw, category } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const found = await resolve(category);
  if (!found) notFound();
  const t = await getTranslations("catalog");
  const trail = await categoryTrail(found.slug);
  const top = trail[0]!;
  const children = found.visible.filter((c) => c.parentSlug === top.slug);
  const links = [
    {
      href: localeHref(`/catalog/${top.slug}`, locale),
      label: `${name(top, locale)} · ${t("all").toLowerCase()}`,
      current: found.slug === top.slug,
    },
    ...children.map((c) => ({
      href: localeHref(`/catalog/${c.slug}`, locale),
      label: name(c, locale),
      current: c.slug === found.slug,
    })),
  ];
  return (
    <ListingPage
      locale={locale}
      basePath={`/catalog/${found.slug}`}
      params={await searchParams}
      scope={{ category: found.slug }}
      title={name(found.category, locale)}
      eyebrow={trail.length > 1 ? name(top, locale) : undefined}
      description={locale === "en" ? found.category.descriptionEn : found.category.descriptionMn}
      crumbs={trail.map((c, i) => ({
        label: name(c, locale),
        href: i < trail.length - 1 ? `/catalog/${c.slug}` : undefined,
      }))}
      categoryLinks={children.length ? links : undefined}
    />
  );
}
