import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { Locale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { HorizonWatcher } from "./HorizonWatcher";

/**
 * The home hero (docs/02 §2, §6, §10.1): the headline sits on the horizon of the
 * steppe; its words rise from the line, then the rule extends across the page.
 * The landscape is drawn from the palette, so it changes with the day/night theme.
 */
export async function Hero({ locale }: { locale: Locale }) {
  const t = await getTranslations("home");
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-stage">
        <svg
          className="hero-land"
          viewBox="0 0 1440 560"
          preserveAspectRatio="xMidYMid slice"
          role="img"
          aria-label={t("heroImage")}
        >
          <defs>
            <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--sky-2)" />
              <stop offset="1" stopColor="var(--sky-1)" />
            </linearGradient>
          </defs>
          <rect width="1440" height="560" fill="url(#hero-sky)" />
          <circle cx="1120" cy="300" r="64" fill="var(--camel)" opacity=".35" />
          <path
            d="M0 330 C 160 300, 260 318, 420 296 S 700 280, 860 304 S 1160 290, 1440 312 L1440 560 L0 560Z"
            fill="var(--hill-far)"
          />
          <path
            d="M0 347 C 220 338, 380 352, 560 344 S 900 336, 1080 350 S 1300 346, 1440 344 L1440 560 L0 560Z"
            fill="var(--hill-mid)"
            opacity=".9"
          />
          <path d="M0 420 C 240 396, 520 430, 760 410 S 1180 400, 1440 426 L1440 560 L0 560Z" fill="var(--hill-near)" />
        </svg>
        <div className="hero-horizon" id="hero-horizon" aria-hidden="true" />
        <div className="wrap hero-copy">
          <p className="eyebrow hero-eyebrow">{t("heroEyebrow")}</p>
          <h1 id="hero-title" className="hero-title">
            <span className="hero-word">{t("heroTitleA")}</span>{" "}
            <span className="hero-word">
              <em>{t("heroTitleB")}</em>
            </span>
          </h1>
        </div>
      </div>
      <div className="wrap hero-sub-wrap">
        <div className="hero-sub">
          <p>{t("heroSub")}</p>
          <Link className="btn btn-ink" href={localeHref("/collections/uvliin-tsugluulga-2026", locale)}>
            {t("heroCta")}
          </Link>
        </div>
      </div>
      <HorizonWatcher targetId="hero-horizon" />
    </section>
  );
}
