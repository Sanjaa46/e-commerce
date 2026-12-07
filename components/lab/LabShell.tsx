import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

/** The console frame: a quiet sidebar (docs/02 §10.10) and the page. */
export async function LabShell({
  active,
  children,
}: {
  active: "overview" | "voicollo" | "webhooks" | "feeds" | "woo" | "tools" | "payments" | "outbox" | "glyphs";
  children: ReactNode;
}) {
  const t = await getTranslations("lab");
  const items = [
    { key: "overview", href: "/lab", label: t("nav.overview") },
    { key: "voicollo", href: "/lab/voicollo", label: t("nav.voicollo") },
    { key: "webhooks", href: "/lab/webhooks", label: t("nav.webhooks") },
    { key: "feeds", href: "/lab/feeds", label: t("nav.feeds") },
    { key: "woo", href: "/lab/woo", label: t("nav.woo") },
    { key: "tools", href: "/lab/tool-calls", label: t("nav.tools") },
    { key: "payments", href: "/lab/payments", label: t("nav.payments") },
    { key: "outbox", href: "/lab/outbox", label: t("nav.outbox") },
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
