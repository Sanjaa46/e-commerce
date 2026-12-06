import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { Locale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { absoluteUrl } from "@/lib/site";

export type Crumb = { label: string; href?: string };

/** «Нүүр / Эмэгтэй / Цамц», plus schema.org BreadcrumbList. */
export async function Breadcrumbs({ crumbs, locale }: { crumbs: Crumb[]; locale: Locale }) {
  const t = await getTranslations("catalog");
  const all: Crumb[] = [{ label: t("home"), href: "/" }, ...crumbs];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: all.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.label,
      ...(c.href ? { item: absoluteUrl(localeHref(c.href, locale)) } : {}),
    })),
  };
  return (
    <nav className="crumbs" aria-label={t("breadcrumb")}>
      <ol>
        {all.map((c, i) => (
          <li key={`${c.label}-${i}`}>
            {c.href && i < all.length - 1 ? (
              <Link href={localeHref(c.href, locale)} className="link-quiet">
                {c.label}
              </Link>
            ) : (
              <span aria-current="page">{c.label}</span>
            )}
          </li>
        ))}
      </ol>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
    </nav>
  );
}
