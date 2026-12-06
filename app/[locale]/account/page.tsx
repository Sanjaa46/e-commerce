import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Stitch } from "@/components/ornaments/Stitch";
import { currentCustomer } from "@/lib/auth/session";
import { toLocale } from "@/lib/i18n/config";
import { formatNumber } from "@/lib/i18n/format";
import { NOINDEX } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "account" });
  return { title: t("title"), other: NOINDEX };
}

/** /account — the logged-in customer's overview (the account area grows in M2.2). */
export default async function AccountPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const customer = await currentCustomer();
  if (!customer) redirect("/login");
  const query = await searchParams;
  const t = await getTranslations("account");
  return (
    <div className="wrap account-page">
      <header className="listing-head">
        <div>
          <h1 className="t-h1">{t("title")}</h1>
          <Stitch />
        </div>
      </header>
      {query.welcome === "1" ? (
        <p className="notice" role="status">
          {t("welcome")}
        </p>
      ) : null}
      {query.reset === "1" ? (
        <p className="notice" role="status">
          {t("resetDone")}
        </p>
      ) : null}
      <p className="account-hello">{t("hello", { name: customer.name })}</p>
      <p>{t("points", { points: formatNumber(customer.loyaltyPoints) })}</p>
      <form action="/api/auth/logout" method="post">
        <button type="submit" className="btn btn-line">
          {t("logout")}
        </button>
      </form>
    </div>
  );
}
