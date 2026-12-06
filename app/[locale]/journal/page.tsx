import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { Stitch } from "@/components/ornaments/Stitch";
import { articles } from "@/lib/content/content";
import { toLocale } from "@/lib/i18n/config";
import { formatDate } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";
import { pageAlternates } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "journal" });
  return { title: t("title"), description: t("intro"), alternates: pageAlternates("/journal", locale) };
}

export default async function JournalPage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("journal");
  const list = await articles(locale);
  return (
    <div className="wrap content-page">
      <Breadcrumbs crumbs={[{ label: t("title") }]} locale={locale} />
      <header className="listing-head">
        <div>
          <h1 className="t-h1">{t("title")}</h1>
          <Stitch />
          <p className="listing-description">{t("intro")}</p>
        </div>
      </header>
      <ul className="article-grid">
        {list.map((a, i) => (
          <li key={a.slug} className={i === 0 ? "article-lead" : undefined}>
            <Link href={localeHref(`/journal/${a.slug}`, locale)} className="article-card">
              {a.cover ? (
                <div className="article-media">
                  <Image
                    src={a.cover}
                    alt=""
                    fill
                    sizes={i === 0 ? "(min-width: 1024px) 60vw, 100vw" : "(min-width: 1024px) 30vw, 50vw"}
                    className="feature-img"
                    priority={i === 0}
                  />
                </div>
              ) : null}
              <p className="eyebrow">
                {a.date ? formatDate(new Date(`${a.date}T12:00:00+08:00`)) : ""} ·{" "}
                {t("minutes", { minutes: a.minutes })}
              </p>
              <h2 className="article-title">{a.title}</h2>
              <p className="article-text">{a.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
