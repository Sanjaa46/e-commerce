import { setRequestLocale } from "next-intl/server";
import { Hero } from "@/components/home/Hero";
import { toLocale } from "@/lib/i18n/config";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  return <Hero locale={locale} />;
}
