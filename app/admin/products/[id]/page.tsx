import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AdminShell } from "@/components/admin/AdminShell";
import { productWithVariants } from "@/lib/admin/products";

export async function generateMetadata() {
  const t = await getTranslations("admin");
  return { title: t("nav.products") };
}

const ERRORS = ["price", "compare_at", "status", "variants", "confirm"];

/** /admin/products/{id} — price, old price, status and stock; a copy; deletion. Each sends Voicollo a webhook. */
export default async function AdminProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const id = Number((await params).id);
  const [t, query, current] = await Promise.all([
    getTranslations("admin"),
    searchParams,
    Number.isSafeInteger(id) ? productWithVariants(id) : Promise.resolve(null),
  ]);
  if (!current) notFound();
  const { product, variants } = current;
  const error = query.error ? (ERRORS.includes(query.error) ? query.error : "form") : null;
  const label = (v: (typeof variants)[number]) =>
    [v.colorMn, v.size ?? v.amountLabel].filter(Boolean).join(" · ") || "—";
  return (
    <AdminShell active="products">
      <header className="lab-head">
        <p>
          <Link href="/admin/products" className="link-quiet">
            ← {t("products.title")}
          </Link>
        </p>
        <h1 className="t-h1">{product.nameMn}</h1>
        <p className="t-code">{product.sku}</p>
        {query.saved || query.created ? (
          <p className="lab-flash" role="status" data-testid="admin-flash" data-hook={query.hook ?? ""}>
            {t(query.created ? "product.created" : "product.saved", { hook: query.hook ?? "—" })}
          </p>
        ) : null}
        {error ? (
          <p className="form-alert" role="alert">
            {t(`product.errors.${error}`)}
          </p>
        ) : null}
      </header>

      <form action={`/api/admin/products/${product.id}`} method="post" className="lab-form-stack admin-product-form">
        <input type="hidden" name="action" value="save" />
        <div className="admin-form-grid">
          <div className="field">
            <label htmlFor="price">{t("product.price")}</label>
            <input id="price" name="price" className="input" inputMode="numeric" defaultValue={product.priceMnt} />
          </div>
          <div className="field">
            <label htmlFor="compare_at">{t("product.compareAt")}</label>
            <input
              id="compare_at"
              name="compare_at"
              className="input"
              inputMode="numeric"
              defaultValue={product.compareAtPriceMnt ?? ""}
              aria-describedby="compare_at-hint"
            />
            <p id="compare_at-hint" className="field-hint">
              {t("product.compareAtHint")}
            </p>
          </div>
          <div className="field">
            <label htmlFor="status">{t("product.status")}</label>
            <select id="status" name="status" className="select" defaultValue={product.status}>
              {(["active", "hidden", "draft"] as const).map((s) => (
                <option key={s} value={s}>
                  {t(`productStatus.${s}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="admin-table-wrap" role="region" aria-label={t("product.variants")} tabIndex={0}>
          <table className="admin-table">
            <caption>{t("product.variants")}</caption>
            <thead>
              <tr>
                <th scope="col">SKU</th>
                <th scope="col">{t("product.option")}</th>
                <th scope="col">{t("product.stock")}</th>
                <th scope="col">{t("product.ownPrice")}</th>
              </tr>
            </thead>
            <tbody>
              {variants.map((v) => (
                <tr key={v.id}>
                  <th scope="row" className="t-code">
                    {v.sku}
                  </th>
                  <td>{label(v)}</td>
                  <td>
                    {v.stock === null ? (
                      <span className="lab-muted">{t("products.untracked")}</span>
                    ) : (
                      <input
                        name={`stock_${v.id}`}
                        className="input admin-number"
                        inputMode="numeric"
                        defaultValue={v.stock}
                        aria-label={`${v.sku} ${t("product.stock")}`}
                      />
                    )}
                  </td>
                  <td>
                    {v.priceMnt === null ? (
                      <span className="lab-muted">—</span>
                    ) : (
                      <input
                        name={`price_${v.id}`}
                        className="input admin-number"
                        inputMode="numeric"
                        defaultValue={v.priceMnt}
                        aria-label={`${v.sku} ${t("product.ownPrice")}`}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="submit" className="btn btn-ink btn-sm">
          {t("product.save")}
        </button>
      </form>

      <div className="lab-grid admin-actions">
        <section className="panel lab-card" aria-labelledby="copy-title">
          <h2 id="copy-title" className="lab-card-title">
            {t("product.copyTitle")}
          </h2>
          <p className="t-small">{t("product.copyNote")}</p>
          <form action={`/api/admin/products/${product.id}`} method="post">
            <input type="hidden" name="action" value="duplicate" />
            <button type="submit" className="btn btn-line btn-sm">
              {t("product.copy")}
            </button>
          </form>
        </section>
        <section className="panel lab-card" id="delete" aria-labelledby="delete-title">
          <h2 id="delete-title" className="lab-card-title">
            {t("product.deleteTitle")}
          </h2>
          <form action={`/api/admin/products/${product.id}`} method="post" className="lab-form-stack">
            <input type="hidden" name="action" value="delete" />
            <div className="field">
              <label htmlFor="confirm">{t("product.confirm", { sku: product.sku })}</label>
              <input id="confirm" name="confirm" className="input" autoComplete="off" />
            </div>
            <button type="submit" className="btn btn-line btn-sm admin-danger">
              {t("product.delete")}
            </button>
          </form>
        </section>
      </div>
    </AdminShell>
  );
}
