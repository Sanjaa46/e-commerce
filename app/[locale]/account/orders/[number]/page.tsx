import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { OrderView } from "@/components/account/OrderView";
import { Stitch } from "@/components/ornaments/Stitch";
import { requireCustomer } from "@/lib/account/guard";
import { customerOrder } from "@/lib/account/orders";
import { toLocale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { NOINDEX } from "@/lib/seo";

type Props = { params: Promise<{ locale: string; number: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, number } = await params;
  const t = await getTranslations({ locale: toLocale(locale), namespace: "order" });
  return { title: t("title", { number: decodeURIComponent(number) }), other: NOINDEX };
}

/** /account/orders/[number] — only the customer's own orders; anyone else's is a 404. */
export default async function OrderPage({ params }: Props) {
  const { locale: raw, number: rawNumber } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const number = decodeURIComponent(rawNumber);
  const customer = await requireCustomer(`/account/orders/${encodeURIComponent(number)}`);
  if (!/^TAL-[A-Z0-9]{1,12}$/.test(number)) notFound();
  const detail = await customerOrder(customer.id, number);
  if (!detail) notFound();
  const t = await getTranslations("order");
  return (
    <>
      <p className="account-back">
        <Link href={localeHref("/account/orders", locale)} className="link-quiet">
          ← {t("back")}
        </Link>
      </p>
      <header className="account-head">
        <h1 className="t-h1">{t("title", { number })}</h1>
        <Stitch />
      </header>
      <OrderView detail={detail} locale={locale} />
    </>
  );
}
