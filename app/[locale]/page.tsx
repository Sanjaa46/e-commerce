import { setRequestLocale } from "next-intl/server";
import { Hero } from "@/components/home/Hero";
import {
  BestSellers,
  CollectionFeature,
  JournalTeaser,
  NewArrivals,
  ServicesStrip,
  StoresStrip,
} from "@/components/home/HomeSections";
import { toLocale } from "@/lib/i18n/config";

/** Home (docs/02 §10.1). Proactive rules R4/R5 target `/` (docs/03 §1.5). */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  return (
    <>
      <Hero locale={locale} />
      <NewArrivals locale={locale} />
      <CollectionFeature locale={locale} />
      <BestSellers locale={locale} />
      <ServicesStrip locale={locale} />
      <StoresStrip locale={locale} />
      <JournalTeaser locale={locale} />
    </>
  );
}
