import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { OrderView } from "@/components/account/OrderView";
import { Stitch } from "@/components/ornaments/Stitch";
import { orderByNumber } from "@/lib/account/orders";
import { currentCustomer } from "@/lib/auth/session";
import { canViewOrder } from "@/lib/checkout/access";
import { toLocale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX } from "@/lib/seo";

type Props = { params: Promise<{ locale: string; number: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "result" });
  return { title: t("title"), other: NOINDEX };
}

/** /checkout/result/[number] — paid, waiting, cash on delivery or failed (docs/02 §10.6). */
export default async function ResultPage({ params }: Props) {
  const { locale: raw, number: rawNumber } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const number = decodeURIComponent(rawNumber);
  if (!/^TAL-\d{4,8}$/.test(number)) notFound();
  const detail = await orderByNumber(number);
  const customer = await currentCustomer();
  if (!detail || !(await canViewOrder(detail.order, customer?.id ?? null))) notFound();
  const t = await getTranslations("result");
  const payment = detail.payments.at(-1);
  const state =
    payment?.status === "paid"
      ? "paid"
      : payment?.status === "failed"
        ? "failed"
        : detail.order.paymentMethod === "cod"
          ? "cod"
          : "pending";
  return (
    <div className="wrap result-page">
      <header className="result-head" data-state={state}>
        <p className="eyebrow">{number}</p>
        <h1 className="t-h1">{t(`${state}.title`)}</h1>
        <Stitch />
        <p className="auth-lead" role="status">
          {t(`${state}.body`)}
        </p>
        <p className="result-actions">
          {state === "pending" || state === "failed" ? (
            <Link href={localeHref(`/checkout/pay/${number}`, locale)} className="btn btn-ink">
              {state === "failed" ? t("retry") : t("pay")}
            </Link>
          ) : null}
          {customer && detail.order.customerId === customer.id ? (
            <Link href={localeHref(`/account/orders/${number}`, locale)} className="btn btn-line">
              {t("inAccount")}
            </Link>
          ) : (
            <Link href={localeHref("/order/track", locale)} className="btn btn-line">
              {t("track")}
            </Link>
          )}
        </p>
      </header>
      <OrderView detail={detail} locale={locale} />
    </div>
  );
}
