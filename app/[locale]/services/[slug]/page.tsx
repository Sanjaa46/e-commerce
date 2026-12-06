import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { Stitch } from "@/components/ornaments/Stitch";
import { ChatButton } from "@/components/voicollo/ChatButton";
import { toLocale } from "@/lib/i18n/config";
import { formatMnt } from "@/lib/i18n/format";
import { pageAlternates } from "@/lib/seo";
import { getServices, getStaff, getStores } from "@/lib/stores/data";

type Props = { params: Promise<{ locale: string; slug: string }> };

async function find(slug: string) {
  return (await getServices()).find((s) => s.slug === slug) ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  const locale = toLocale(raw);
  const svc = await find(slug);
  if (!svc) return {};
  return {
    title: locale === "en" ? svc.nameEn : svc.nameMn,
    description: locale === "en" ? svc.summaryEn : svc.summaryMn,
    alternates: pageAlternates(`/services/${slug}`, locale),
  };
}

export default async function ServicePage({ params }: Props) {
  const { locale: raw, slug } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const svc = await find(slug);
  if (!svc) notFound();
  const t = await getTranslations("services");
  const s = await getTranslations("store");
  const [staff, stores] = await Promise.all([getStaff(), getStores()]);
  const name = locale === "en" ? svc.nameEn : svc.nameMn;
  return (
    <div className="wrap content-page">
      <Breadcrumbs crumbs={[{ label: t("title"), href: "/services" }, { label: name }]} locale={locale} />
      <div className="content-grid">
        <header className="content-head">
          <p className="eyebrow">{t("title")}</p>
          <h1 className="t-h1">{name}</h1>
          <Stitch />
          <p className="content-lede">{locale === "en" ? svc.summaryEn : svc.summaryMn}</p>
          <ChatButton label={t("book")} className="btn btn-ink" />
          <p className="t-small lab-muted">{t("bookNote")}</p>
        </header>
        <article className="content-main prose-tal">
          <p>{locale === "en" ? svc.descriptionEn : svc.descriptionMn}</p>
          <dl className="spec-list">
            <div>
              <dt>{t("duration")}</dt>
              <dd>
                {s("minutes", { minutes: svc.minutes })} · {t("pause", { minutes: svc.pauseMinutes })}
              </dd>
            </div>
            <div>
              <dt>{t("price")}</dt>
              <dd>{svc.priceMnt === 0 ? t("free") : formatMnt(svc.priceMnt)}</dd>
            </div>
            <div>
              <dt>{t("staff")}</dt>
              <dd>
                {svc.staff
                  .map((slug2) => staff.find((x) => x.slug === slug2))
                  .filter(Boolean)
                  .map((x) => `${x!.name} (${locale === "en" ? x!.roleEn : x!.roleMn})`)
                  .join(", ")}
              </dd>
            </div>
            <div>
              <dt>{t("where")}</dt>
              <dd>
                {svc.stores
                  .map((slug2) => stores.find((x) => x.slug === slug2))
                  .filter(Boolean)
                  .map((x) => (locale === "en" ? x!.nameEn : x!.nameMn))
                  .join(", ")}
              </dd>
            </div>
          </dl>
          <p className="t-small lab-muted">{t("rules")}</p>
        </article>
      </div>
    </div>
  );
}
