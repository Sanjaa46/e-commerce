import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Stitch } from "@/components/ornaments/Stitch";
import type { Locale } from "@/lib/i18n/config";
import { formatPhone } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeChoice } from "./ThemeChoice";

export async function Footer({ locale }: { locale: Locale }) {
  const t = await getTranslations("footer");
  const shell = await getTranslations("shell");
  const href = (path: string) => localeHref(path, locale);
  const columns = [
    {
      title: t("shop"),
      links: [
        [shell("nav.women"), "/catalog/emegtei"],
        [shell("nav.men"), "/catalog/eregtei"],
        [shell("nav.kids"), "/catalog/khuukhed"],
        [shell("nav.home"), "/catalog/ger-akhui"],
        [shell("nav.accessories"), "/catalog/dagaldakh"],
        [t("giftCards"), "/product/belgiin-kart"],
        [t("new"), "/new"],
        [t("sale"), "/sale"],
      ],
    },
    {
      title: t("help"),
      links: [
        [t("faq"), "/help"],
        [t("delivery"), "/help/khurgelt"],
        [t("returns"), "/help/butsaalt"],
        [t("payment"), "/help/tulbur"],
        [t("sizing"), "/help/khemjee"],
        [t("care"), "/help/archilgaa"],
        [t("track"), "/order/track"],
      ],
    },
    {
      title: t("company"),
      links: [
        [t("about"), "/about"],
        [t("stores"), "/stores"],
        [t("services"), "/services"],
        [t("journal"), "/journal"],
        [t("contact"), "/contact"],
      ],
    },
  ] as const;

  return (
    <footer className="site-footer">
      <div className="wrap">
        <Stitch className="footer-stitch" stretch sew={false} />
        <div className="footer-grid">
          <div className="footer-brand">
            <p className="footer-mark" aria-hidden="true">
              ТАЛ
            </p>
            <p className="footer-tagline">{shell("tagline")}</p>
            <address className="footer-visit">
              <span className="eyebrow">{t("visit")}</span>
              <span>{t("visitAddress")}</span>
              <span>{t("visitHours")}</span>
              <span>
                {t("phone")}:{" "}
                <a className="link-stitch" href="tel:+97699000081">
                  {formatPhone("99000081")}
                </a>
              </span>
            </address>
          </div>
          {columns.map((column) => (
            <nav key={column.title} className="footer-col" aria-label={column.title}>
              <h2 className="eyebrow">{column.title}</h2>
              <ul>
                {column.links.map(([label, path]) => (
                  <li key={path}>
                    <Link href={href(path)} className="link-quiet">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="footer-base">
          <p className="footer-mock">
            <span className="ribbon">{shell("ribbon")}</span> {t("mock")}
          </p>
          <div className="footer-controls">
            <ThemeChoice
              labels={{
                legend: shell("theme.legend"),
                system: shell("theme.system"),
                light: shell("theme.light"),
                dark: shell("theme.dark"),
              }}
            />
            <Suspense fallback={null}>
              <LanguageSwitch
                locale={locale}
                label={shell("language.other")}
                ariaLabel={shell("language.otherLabel")}
                className="footer-lang link-quiet"
              />
            </Suspense>
          </div>
          <p className="footer-legal">
            <span>{t("copyright", { year: new Date().getFullYear() })}</span>
            <Link href={href("/legal/terms")} className="link-quiet">
              {t("terms")}
            </Link>
            <Link href={href("/legal/privacy")} className="link-quiet">
              {t("privacy")}
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
