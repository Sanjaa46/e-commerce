import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { Stitch } from "@/components/ornaments/Stitch";
import { ChatButton } from "@/components/voicollo/ChatButton";
import { faq, helpPage, HELP_TOPICS } from "@/lib/content/content";
import { toLocale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { pageAlternates } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "help" });
  return { title: t("title"), description: t("intro"), alternates: pageAlternates("/help", locale) };
}

/** The help centre: topics and the 40 FAQ answers (docs/04 §8), all server-rendered for the crawl. */
export default async function HelpPage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("help");
  const pages = (await Promise.all(HELP_TOPICS.map((topic) => helpPage(topic, locale)))).filter((p) => p && !p.retired);
  const entries = faq();
  const topics = [...new Set(entries.map((e) => e.topic))];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((e) => ({
      "@type": "Question",
      name: e.q[locale],
      acceptedAnswer: { "@type": "Answer", text: e.a[locale] },
    })),
  };
  return (
    <div className="wrap content-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <Breadcrumbs crumbs={[{ label: t("title") }]} locale={locale} />
      <header className="listing-head">
        <div>
          <h1 className="t-h1">{t("title")}</h1>
          <Stitch />
          <p className="listing-description">{t("intro")}</p>
        </div>
      </header>
      <section aria-labelledby="topics-title">
        <h2 id="topics-title" className="visually-hidden">
          {t("topics")}
        </h2>
        <ul className="topic-grid">
          {pages.map((p) => (
            <li key={p!.key}>
              <Link href={localeHref(`/${p!.key}`, locale)} className="topic-card">
                <span className="topic-title">{p!.title}</span>
                <span className="topic-text">{p!.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="section" aria-labelledby="faq-title">
        <div className="section-title">
          <div>
            <h2 id="faq-title" className="t-h2">
              {t("faq")}
            </h2>
            <Stitch />
          </div>
        </div>
        <div className="faq-groups">
          {topics.map((topic) => (
            <section key={topic} className="faq-group" aria-labelledby={`faq-${topic}`}>
              <h3 id={`faq-${topic}`} className="eyebrow">
                {t.has(`topicNames.${topic}`) ? t(`topicNames.${topic}`) : topic}
              </h3>
              {entries
                .filter((e) => e.topic === topic)
                .map((e) => (
                  <details key={e.id} className="faq-item" id={e.id}>
                    <summary>{e.q[locale]}</summary>
                    <p>{e.a[locale]}</p>
                  </details>
                ))}
            </section>
          ))}
        </div>
      </section>
      <aside className="help-cta">
        <p className="t-h3">{t("notFound")}</p>
        <p className="lab-muted">{t("notFoundBody")}</p>
        <ChatButton label={t("chat")} className="btn btn-ink" />
      </aside>
    </div>
  );
}
