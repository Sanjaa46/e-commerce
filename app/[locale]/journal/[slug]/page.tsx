import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ContentPage } from "@/components/content/ContentPage";
import { article } from "@/lib/content/content";
import { toLocale } from "@/lib/i18n/config";
import { formatDate } from "@/lib/i18n/format";
import { pageAlternates } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  const locale = toLocale(raw);
  const page = await article(slug, locale);
  if (!page) return {};
  return {
    title: page.title,
    description: page.description,
    alternates: pageAlternates(`/journal/${slug}`, locale),
    openGraph: {
      type: "article",
      title: page.title,
      description: page.description,
      images: page.meta.cover ? [absoluteUrl(page.meta.cover)] : undefined,
    },
  };
}

export default async function ArticlePage({ params }: Props) {
  const { locale: raw, slug } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const page = await article(slug, locale);
  if (!page || page.retired) notFound();
  const t = await getTranslations("journal");
  return (
    <ContentPage
      page={page}
      locale={locale}
      eyebrow={`${page.meta.date ? formatDate(new Date(`${page.meta.date}T12:00:00+08:00`)) : ""} · ${t("minutes", { minutes: Number(page.meta.minutes ?? 3) })}`}
      crumbs={[{ label: t("title"), href: "/journal" }, { label: page.title }]}
      aside={
        page.meta.cover ? (
          <div className="article-media content-cover">
            <Image
              src={page.meta.cover}
              alt=""
              fill
              sizes="(min-width: 1024px) 34vw, 100vw"
              className="feature-img"
              priority
            />
          </div>
        ) : null
      }
    />
  );
}
