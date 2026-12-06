import type { ReactNode } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AccountNav } from "@/components/account/AccountNav";
import { toLocale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";

const SECTIONS = [
  { path: "/account", key: "overview" },
  { path: "/account/orders", key: "orders" },
  { path: "/account/addresses", key: "addresses" },
  { path: "/account/profile", key: "profile" },
  { path: "/account/wishlist", key: "wishlist" },
] as const;

/** The account area (docs/01 §6): a quiet menu beside each page; pages check the login. */
export default async function AccountLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("account.nav");
  return (
    <div className="wrap account">
      <AccountNav
        label={t("label")}
        logout={t("logout")}
        items={SECTIONS.map((s) => ({ path: s.path, href: localeHref(s.path, locale), label: t(s.key) }))}
      />
      <div className="account-main">{children}</div>
    </div>
  );
}
