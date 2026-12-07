import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

export type AdminSection =
  "overview" | "products" | "orders" | "voicollo-orders" | "bookings" | "customers" | "sync" | "export";

/** The mock back office's frame: the console sidebar (docs/02 §10.10) with the shop's own sections. */
export async function AdminShell({ active, children }: { active: AdminSection; children: ReactNode }) {
  const t = await getTranslations("admin");
  const items: { key: AdminSection; href: string }[] = [
    { key: "overview", href: "/admin" },
    { key: "products", href: "/admin/products" },
    { key: "orders", href: "/admin/orders" },
    { key: "voicollo-orders", href: "/admin/voicollo-orders" },
    { key: "bookings", href: "/admin/bookings" },
    { key: "customers", href: "/admin/customers" },
    { key: "sync", href: "/admin/sync" },
    { key: "export", href: "/admin/export" },
  ];
  return (
    <div className="lab">
      <aside className="lab-side">
        <p className="lab-brand">
          <span className="wordmark-mark" aria-hidden="true">
            ТАЛ
          </span>
          <span className="ribbon">{t("ribbon").toUpperCase()}</span>
        </p>
        <nav aria-label={t("nav.label")}>
          <ul className="lab-nav">
            {items.map((item) => (
              <li key={item.key}>
                <Link href={item.href} className="lab-nav-link" aria-current={item.key === active ? "page" : undefined}>
                  {t(`nav.${item.key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="lab-side-foot">
          <Link href="/lab" className="link-quiet">
            {t("nav.lab")}
          </Link>
          <Link href="/" className="link-quiet">
            {t("nav.store")}
          </Link>
        </div>
      </aside>
      <main id="main" className="lab-main">
        {children}
      </main>
    </div>
  );
}
