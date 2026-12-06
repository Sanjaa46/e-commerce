import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ContentPage } from "@/components/content/ContentPage";
import { ChatButton } from "@/components/voicollo/ChatButton";
import { faq, helpPage } from "@/lib/content/content";
import { toLocale } from "@/lib/i18n/config";
import { pageAlternates } from "@/lib/seo";

type Props = { params: Promise<{ locale: string; topic: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: raw, topic } = await params;
  const locale = toLocale(raw);
  const page = await helpPage(topic, locale);
  if (!page) return {};
  return { title: page.title, description: page.description, alternates: pageAlternates(`/help/${topic}`, locale) };
}

export default async function HelpTopicPage({ params }: Props) {
  const { locale: raw, topic } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const page = await helpPage(topic, locale);
  // A retired page answers 410 from the middleware (M3); here it simply disappears.
  if (!page || page.retired) notFound();
  const t = await getTranslations("help");
  const related = faq().filter((e) => e.topic === topic);
  return (
    <ContentPage
      page={page}
      locale={locale}
      eyebrow={t("title")}
      crumbs={[{ label: t("title"), href: "/help" }, { label: page.title }]}
      aside={<ChatButton label={t("chat")} className="btn btn-line btn-sm content-chat" />}
      after={
        related.length ? (
          <section className="faq-group content-faq" aria-labelledby="topic-faq">
            <h2 id="topic-faq" className="eyebrow">
              {t("faq")}
            </h2>
            {related.map((e) => (
              <details key={e.id} className="faq-item">
                <summary>{e.q[locale]}</summary>
                <p>{e.a[locale]}</p>
              </details>
            ))}
          </section>
        ) : null
      }
    />
  );
}
