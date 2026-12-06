import { MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListingPage } from "@/components/catalog/ListingPage";
import { ChatButton } from "@/components/voicollo/ChatButton";
import type { Params } from "@/lib/catalog/params";
import { toLocale } from "@/lib/i18n/config";
import { NOINDEX } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Params> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "catalog.search" });
  return { title: t("title"), other: NOINDEX };
}

export default async function SearchPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("catalog.search");
  const nf = await getTranslations("notFound");
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const form = (
    <form action="/search" method="get" role="search" className="search-form">
      {locale === "en" ? <input type="hidden" name="lang" value="en" /> : null}
      <label htmlFor="search-q" className="visually-hidden">
        {t("label")}
      </label>
      <input
        id="search-q"
        name="q"
        type="search"
        className="input"
        defaultValue={q}
        placeholder={t("placeholder")}
        autoComplete="off"
      />
      <button type="submit" className="btn btn-ink">
        <MagnifyingGlass size={18} weight="light" aria-hidden="true" />
        {t("submit")}
      </button>
    </form>
  );
  if (!q) {
    return (
      <div className="wrap search-empty">
        <h1 className="t-h1">{t("prompt")}</h1>
        {form}
      </div>
    );
  }
  return (
    <ListingPage
      locale={locale}
      basePath="/search"
      params={query}
      scope={{ q }}
      title={t("results", { q })}
      crumbs={[{ label: t("title") }]}
      intro={
        <div className="search-intro">
          {form}
          <p className="t-small lab-muted">{t("hint")}</p>
          <ChatButton label={nf("chat")} className="btn btn-ghost btn-sm" />
        </div>
      }
    />
  );
}
