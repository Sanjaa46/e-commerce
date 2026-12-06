import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { OrderStatusBadge } from "@/components/account/OrderView";
import { Stitch } from "@/components/ornaments/Stitch";
import { requireCustomer } from "@/lib/account/guard";
import { customerOrders } from "@/lib/account/orders";
import { toLocale } from "@/lib/i18n/config";
import { formatDate, formatMnt } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "account.orders" });
  return { title: t("title"), other: NOINDEX };
}

/** /account/orders — every order, newest first. */
export default async function OrdersPage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const customer = await requireCustomer("/account/orders");
  const t = await getTranslations("account");
  const list = await customerOrders(customer.id);
  return (
    <>
      <header className="account-head">
        <h1 className="t-h1">{t("orders.title")}</h1>
        <Stitch />
      </header>
      {list.length === 0 ? (
        <p>
          {t("noOrders")}{" "}
          <Link href={localeHref("/catalog", locale)} className="link">
            {t("shopNow")}
          </Link>
        </p>
      ) : (
        <ul className="order-list">
          {list.map((o) => (
            <li key={o.number}>
              <Link href={localeHref(`/account/orders/${o.number}`, locale)} className="order-row">
                <span className="t-code">{o.number}</span>
                <span>{formatDate(o.placedAt)}</span>
                <OrderStatusBadge status={o.status} />
                <span className="order-row-items">{t("orders.items", { count: o.itemCount })}</span>
                <span className="order-row-total">{formatMnt(o.total)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
