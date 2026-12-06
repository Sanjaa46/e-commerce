import { X } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Olzii } from "@/components/ornaments/Olzii";
import { Stitch } from "@/components/ornaments/Stitch";
import { listProducts, SORTS, type ListingQuery } from "@/lib/catalog/data";
import { activeFilterCount, parseListing, withParams, type Params } from "@/lib/catalog/params";
import type { Locale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { Breadcrumbs, type Crumb } from "./Breadcrumbs";
import { FilterPanel } from "./FilterPanel";
import { ProductGrid } from "./ProductCard";
import { SortSelect } from "./SortSelect";

type Props = {
  locale: Locale;
  basePath: string;
  params: Params;
  scope: Omit<ListingQuery, "sizes" | "colors" | "materials" | "prices" | "inStock" | "onSale" | "sort" | "page">;
  title: string;
  eyebrow?: string;
  description?: string | null;
  crumbs: Crumb[];
  categoryLinks?: { href: string; label: string; current?: boolean }[];
  intro?: ReactNode;
  showSaleFilter?: boolean;
};

/** Every listing (catalog, category, collection, sale, new, search) shares this page (docs/02 §10.2). */
export async function ListingPage({
  locale,
  basePath,
  params,
  scope,
  title,
  eyebrow,
  description,
  crumbs,
  categoryLinks,
  intro,
  showSaleFilter = true,
}: Props) {
  const t = await getTranslations("catalog");
  const filters = parseListing(params);
  const listing = await listProducts({ ...filters, ...scope }, locale);
  const formId = "catalog-filters";
  const active = activeFilterCount(filters);
  const action = basePath;
  const href = (changes: Record<string, string | string[] | null>) =>
    localeHref(withParams(basePath, params, { lang: null, ...changes }), locale);
  const chips: { label: string; href: string }[] = [
    ...(filters.sizes ?? []).map((v) => ({
      label: `${t("filters.size")}: ${v}`,
      href: href({ size: (filters.sizes ?? []).filter((s) => s !== v), page: null }),
    })),
    ...(filters.colors ?? []).map((v) => ({
      label: `${t("filters.color")}: ${listing.facets.colors.find((c) => c.value === v)?.label ?? v}`,
      href: href({ color: (filters.colors ?? []).filter((s) => s !== v), page: null }),
    })),
    ...(filters.materials ?? []).map((v) => ({
      label: t.has(`materials.${v}`) ? t(`materials.${v}`) : v,
      href: href({ mat: (filters.materials ?? []).filter((s) => s !== v), page: null }),
    })),
    ...(filters.prices ?? []).map((v) => ({
      label: t.has(`prices.${v}`) ? t(`prices.${v}`) : v,
      href: href({ price: (filters.prices ?? []).filter((s) => s !== v), page: null }),
    })),
    ...(filters.inStock ? [{ label: t("filters.inStock"), href: href({ stock: null, page: null }) }] : []),
    ...(filters.onSale ? [{ label: t("filters.onSale"), href: href({ sale: null, page: null }) }] : []),
  ];
  const clearAll = href({ size: null, color: null, mat: null, price: null, stock: null, sale: null, page: null });

  return (
    <div className="wrap listing">
      <Breadcrumbs crumbs={crumbs} locale={locale} />
      <header className="listing-head">
        <div>
          {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
          <h1 className="t-h1">{title}</h1>
          <Stitch />
          {description ? <p className="listing-description">{description}</p> : null}
        </div>
        <div className="listing-tools">
          <p className="listing-count" aria-live="polite">
            {t("count", { count: listing.total })}
          </p>
          <SortSelect
            form={formId}
            label={t("sort.label")}
            value={filters.sort ?? "featured"}
            options={SORTS.map((s) => ({ value: s, label: t(`sort.${s}`) }))}
          />
        </div>
      </header>
      {intro}
      <div className="listing-body">
        <FilterPanel
          id={formId}
          action={action}
          labels={{
            open: active ? t("filters.openCount", { count: active }) : t("filters.open"),
            title: t("filters.title"),
            close: t("filters.close"),
            apply: t("filters.apply", { count: listing.total }),
          }}
        >
          {locale === "en" ? <input type="hidden" name="lang" value="en" /> : null}
          {filters.q ? <input type="hidden" name="q" value={filters.q} /> : null}
          {categoryLinks?.length ? (
            <fieldset className="filter-group">
              <legend className="filter-legend">{t("filters.category")}</legend>
              <ul className="filter-links">
                {categoryLinks.map((c) => (
                  <li key={c.href}>
                    <Link href={c.href} className="link-quiet" aria-current={c.current ? "page" : undefined}>
                      {c.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : null}
          {listing.facets.sizes.length > 1 ? (
            <fieldset className="filter-group">
              <legend className="filter-legend">{t("filters.size")}</legend>
              <div className="filter-chips">
                {listing.facets.sizes.map((s) => (
                  <label key={s.value} className="chip-check">
                    <input
                      type="checkbox"
                      name="size"
                      value={s.value}
                      defaultChecked={filters.sizes?.includes(s.value)}
                    />
                    <span>{s.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          {listing.facets.colors.length > 1 ? (
            <fieldset className="filter-group">
              <legend className="filter-legend">{t("filters.color")}</legend>
              <div className="filter-colors">
                {listing.facets.colors.map((c) => (
                  <label key={c.value} className="color-check">
                    <input
                      type="checkbox"
                      name="color"
                      value={c.value}
                      defaultChecked={filters.colors?.includes(c.value)}
                    />
                    <span className="dot" style={{ background: c.hex }} aria-hidden="true" />
                    <span>{c.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          {listing.facets.prices.length > 1 ? (
            <fieldset className="filter-group">
              <legend className="filter-legend">{t("filters.price")}</legend>
              {listing.facets.prices.map((p) => (
                <label key={p.value} className="check">
                  <input
                    type="checkbox"
                    name="price"
                    value={p.value}
                    defaultChecked={filters.prices?.includes(p.value)}
                  />
                  <span>{t(`prices.${p.value}`)}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
          {listing.facets.materials.length > 1 ? (
            <fieldset className="filter-group">
              <legend className="filter-legend">{t("filters.material")}</legend>
              {listing.facets.materials.map((m) => (
                <label key={m} className="check">
                  <input type="checkbox" name="mat" value={m} defaultChecked={filters.materials?.includes(m)} />
                  <span>{t(`materials.${m}`)}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
          <fieldset className="filter-group">
            <legend className="visually-hidden">{t("filters.title")}</legend>
            <label className="check">
              <input type="checkbox" name="stock" value="1" defaultChecked={filters.inStock} />
              <span>{t("filters.inStock")}</span>
            </label>
            {showSaleFilter ? (
              <label className="check">
                <input type="checkbox" name="sale" value="1" defaultChecked={filters.onSale} />
                <span>{t("filters.onSale")}</span>
              </label>
            ) : null}
          </fieldset>
        </FilterPanel>

        <section className="listing-results" aria-label={title}>
          {chips.length > 0 ? (
            <div className="active-filters" role="group" aria-label={t("filters.active")}>
              {chips.map((chip) => (
                <Link
                  key={chip.href + chip.label}
                  href={chip.href}
                  scroll={false}
                  className="filter-chip"
                  aria-label={t("filters.remove", { label: chip.label })}
                >
                  {chip.label}
                  <X size={14} weight="light" aria-hidden="true" />
                </Link>
              ))}
              <Link href={clearAll} scroll={false} className="link-quiet active-filters-clear">
                {t("filters.clear")}
              </Link>
            </div>
          ) : null}
          {listing.items.length > 0 ? (
            <ProductGrid cards={listing.items} locale={locale} eager={2} />
          ) : (
            <div className="empty-state listing-empty">
              <Olzii size={72} />
              <p className="t-h3">{t("empty")}</p>
              <p className="empty-state-body">{t("emptyHint")}</p>
              <Link href={localeHref("/catalog", locale)} className="btn btn-line">
                {t("all")}
              </Link>
            </div>
          )}
          {listing.page < listing.pages ? (
            <div className="load-more">
              <p className="t-small lab-muted">{t("shownOf", { shown: listing.shown, total: listing.total })}</p>
              <Link href={href({ page: String(listing.page + 1) })} scroll={false} className="btn btn-line">
                {t("loadMore")}
              </Link>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
