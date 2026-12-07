import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

/** The console frame: a quiet sidebar (docs/02 §10.10) and the page. */
export async function LabShell({
  active,
  children,
}: {
  active:
    | "overview"
    | "voicollo"
    | "setup"
    | "scenarios"
    | "webhooks"
    | "tools"
    | "outbox"
    | "feeds"
    | "woo"
    | "payments"
    | "analytics"
    | "reset"
    | "glyphs";
  children: ReactNode;
}) {
  const t = await getTranslations("lab");
  const items = [
    // docs/02 §10.10's order, with the WooCommerce and payment pages beside their kin.
    { key: "overview", href: "/lab", label: t("nav.overview") },
    { key: "voicollo", href: "/lab/voicollo", label: t("nav.voicollo") },
    { key: "setup", href: "/lab/setup", label: t("nav.setup") },
    { key: "scenarios", href: "/lab/scenarios", label: t("nav.scenarios") },
    { key: "webhooks", href: "/lab/webhooks", label: t("nav.webhooks") },
    { key: "tools", href: "/lab/tool-calls", label: t("nav.tools") },
    { key: "outbox", href: "/lab/outbox", label: t("nav.outbox") },
    { key: "feeds", href: "/lab/feeds", label: t("nav.feeds") },
    { key: "woo", href: "/lab/woo", label: t("nav.woo") },
    { key: "payments", href: "/lab/payments", label: t("nav.payments") },
    { key: "analytics", href: "/lab/analytics", label: t("nav.analytics") },
    { key: "reset", href: "/lab/reset", label: t("nav.reset") },
    { key: "glyphs", href: "/lab/glyphs", label: t("nav.glyphs") },
  ] as const;
  return (
    <div className="lab">
      <aside className="lab-side">
        <p className="lab-brand">
          <span className="wordmark-mark" aria-hidden="true">
            ТАЛ
          </span>
          <span className="ribbon">{t("console").toUpperCase()}</span>
        </p>
        <nav aria-label={t("nav.label")}>
          <ul className="lab-nav">
            {items.map((item) => (
              <li key={item.key}>
                <Link href={item.href} className="lab-nav-link" aria-current={item.key === active ? "page" : undefined}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="lab-side-foot">
          <Link href="/" className="link-quiet">
            {t("nav.store")}
          </Link>
          <form action="/api/lab/logout" method="post">
            <button type="submit" className="btn btn-sm btn-quiet">
              {t("nav.logout")}
            </button>
          </form>
        </div>
      </aside>
      <main id="main" className="lab-main">
        {children}
      </main>
    </div>
  );
}
