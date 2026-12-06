import { MagnifyingGlass, User } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { currentCustomer } from "@/lib/auth/session";
import type { Locale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { BagLink } from "./BagLink";
import { MobileMenu } from "./MobileMenu";
import { Wordmark } from "./Wordmark";

export const NAV = [
  { key: "women", href: "/catalog/emegtei" },
  { key: "men", href: "/catalog/eregtei" },
  { key: "kids", href: "/catalog/khuukhed" },
  { key: "home", href: "/catalog/ger-akhui" },
  { key: "accessories", href: "/catalog/dagaldakh" },
  { key: "services", href: "/services" },
] as const;

export async function Header({ locale }: { locale: Locale }) {
  const t = await getTranslations("shell");
  const href = (path: string) => localeHref(path, locale);
  const items = NAV.map((n) => ({ href: href(n.href), label: t(`nav.${n.key}`) }));
  // Logged out, the icon goes straight to /login; logged in, it carries a dot and the first name.
  const customer = await currentCustomer();
  const account = customer
    ? { href: href("/account"), label: t("accountOf", { name: customer.name.split(" ")[0] ?? customer.name }) }
    : { href: href("/login"), label: t("login") };
  return (
    <header className="site-header">
      <div className="wrap site-header-row">
        <div className="site-header-start">
          <MobileMenu
            items={items}
            extra={[account, { href: href("/search"), label: t("search") }]}
            labels={{ open: t("menu"), close: t("closeMenu"), nav: t("nav.label") }}
          />
          <Wordmark href={href("/")} label={t("home")} />
          <span className="ribbon" title={t("ribbonNote")}>
            {t("ribbon")}
          </span>
        </div>
        <nav className="site-nav" aria-label={t("nav.label")}>
          <ul>
            {items.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="site-nav-link">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="site-header-end">
          <Link href={href("/search")} className="shell-icon" aria-label={t("search")}>
            <MagnifyingGlass size={22} weight="light" aria-hidden="true" />
          </Link>
          <Link
            href={account.href}
            className="shell-icon shell-icon-account"
            aria-label={account.label}
            data-signed-in={customer ? "" : undefined}
          >
            <User size={22} weight="light" aria-hidden="true" />
          </Link>
          <BagLink href={href("/cart")} />
        </div>
      </div>
    </header>
  );
}
