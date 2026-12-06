import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "@/components/catalog/Breadcrumbs";
import { Stitch } from "@/components/ornaments/Stitch";
import type { Page } from "@/lib/content/content";
import type { Locale } from "@/lib/i18n/config";
import { ContentBody } from "./ContentBody";

/** Editorial layout for help, company and journal pages (asymmetric 5/7, docs/02 §5). */
export function ContentPage({
  page,
  locale,
  crumbs,
  eyebrow,
  aside,
  after,
}: {
  page: Page;
  locale: Locale;
  crumbs: Crumb[];
  eyebrow?: string;
  aside?: ReactNode;
  after?: ReactNode;
}) {
  return (
    <div className="wrap content-page">
      <Breadcrumbs crumbs={crumbs} locale={locale} />
      <div className="content-grid">
        <header className="content-head">
          {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
          <h1 className="t-h1">{page.title}</h1>
          <Stitch />
          {page.description ? <p className="content-lede">{page.description}</p> : null}
          {aside}
        </header>
        <article className="content-main">
          <ContentBody segments={page.segments} locale={locale} />
          {after}
        </article>
      </div>
    </div>
  );
}
