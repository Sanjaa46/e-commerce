import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { OrderStatusBadge } from "@/components/account/OrderView";
import { Stitch } from "@/components/ornaments/Stitch";
import { requireCustomer } from "@/lib/account/guard";
import { customerOrders } from "@/lib/account/orders";
import { toLocale } from "@/lib/i18n/config";
import { formatDate, formatMnt, formatNumber } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "account" });
  return { title: t("title"), other: NOINDEX };
}

/** /account — greeting, loyalty points and the latest orders. */
export default async function AccountPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const customer = await requireCustomer("/account");
  const query = await searchParams;
  const t = await getTranslations("account");
  const recent = await customerOrders(customer.id, 3);
  return (
    <>
      <header className="account-head">
        <h1 className="t-h1">{t("title")}</h1>
        <Stitch />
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

      <section className="account-card" aria-labelledby="points-title">
        <h2 id="points-title" className="t-h3">
          {t("points.title")}
        </h2>
        <p className="account-points">
          {t("points.value", {
            points: formatNumber(customer.loyaltyPoints),
            value: formatMnt(customer.loyaltyPoints * 10),
          })}
        </p>
        <p className="t-small lab-muted">{t("points.note")}</p>
      </section>

      <section className="account-card" aria-labelledby="recent-title">
        <h2 id="recent-title" className="t-h3">
          {t("recent")}
        </h2>
        {recent.length === 0 ? (
          <p>
            {t("noOrders")}{" "}
            <Link href={localeHref("/catalog", locale)} className="link">
              {t("shopNow")}
            </Link>
          </p>
        ) : (
          <>
            <ul className="order-list">
              {recent.map((o) => (
                <li key={o.number}>
                  <Link href={localeHref(`/account/orders/${o.number}`, locale)} className="order-row">
                    <span className="t-code">{o.number}</span>
                    <span>{formatDate(o.placedAt)}</span>
                    <OrderStatusBadge status={o.status} />
                    <span className="order-row-total">{formatMnt(o.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p>
              <Link href={localeHref("/account/orders", locale)} className="link">
                {t("allOrders")}
              </Link>
            </p>
          </>
        )}
      </section>
    </>
  );
}
