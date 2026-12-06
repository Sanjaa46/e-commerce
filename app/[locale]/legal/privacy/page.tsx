import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { ContentPage } from "@/components/content/ContentPage";
import { companyPage } from "@/lib/content/content";
import { toLocale } from "@/lib/i18n/config";
import { pageAlternates } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const page = await companyPage("privacy", locale);
  return page
    ? { title: page.title, description: page.description, alternates: pageAlternates("/legal/privacy", locale) }
    : {};
}

export default async function Page({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const page = await companyPage("privacy", locale);
  if (!page || page.retired) notFound();
  return <ContentPage page={page} locale={locale} crumbs={[{ label: page.title }]} />;
}
