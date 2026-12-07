import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AdminShell } from "@/components/admin/AdminShell";
import { productList } from "@/lib/admin/products";
import { formatMnt } from "@/lib/i18n/format";

export async function generateMetadata() {
  const t = await getTranslations("admin");
  return { title: t("nav.products") };
}

/** /admin/products — the catalog; an edit sends Voicollo a WooCommerce-style webhook (docs/03 §2.3). */
export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [t, params, all] = await Promise.all([getTranslations("admin"), searchParams, productList()]);
  const q = (params.q ?? "").trim().toLowerCase();
  const list = q ? all.filter((p) => p.sku.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)) : all;
  return (
    <AdminShell active="products">
      <header className="lab-head">
        <h1 className="t-h1">{t("products.title")}</h1>
        <p className="lab-muted prose-tal">{t("products.body")}</p>
        {params.deleted ? (
          <p className="lab-flash" role="status" data-testid="admin-flash">
            {t("products.deleted", { sku: params.deleted, hook: params.hook ?? "—" })}
          </p>
        ) : null}
      </header>
      <form method="get" className="lab-form admin-search" role="search">
        <div className="field">
          <label htmlFor="q">{t("products.search")}</label>
          <input id="q" name="q" className="input" defaultValue={params.q ?? ""} />
        </div>
        <button type="submit" className="btn btn-line btn-sm">
          {t("products.find")}
        </button>
      </form>
      <div className="admin-table-wrap" role="region" aria-label={t("products.title")} tabIndex={0}>
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">SKU</th>
              <th scope="col">{t("products.name")}</th>
              <th scope="col">{t("products.price")}</th>
              <th scope="col">{t("products.status")}</th>
              <th scope="col">{t("products.stock")}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} data-sku={p.sku}>
                <td className="t-code">
                  <Link href={`/admin/products/${p.id}`} className="link">
                    {p.sku}
                  </Link>
                </td>
                <td>{p.name}</td>
                <td>
                  {formatMnt(p.priceMnt)}
                  {p.compareAtMnt ? <s className="lab-muted"> {formatMnt(p.compareAtMnt)}</s> : null}
                </td>
                <td>
                  <span className="admin-status" data-status={p.status}>
                    {t(`productStatus.${p.status}`)}
                  </span>
                </td>
                <td>{p.stock ?? t("products.untracked")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
