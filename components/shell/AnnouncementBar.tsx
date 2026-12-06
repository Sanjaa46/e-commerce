import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import type { Locale } from "@/lib/i18n/config";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeToggle } from "./ThemeToggle";

export async function AnnouncementBar({ locale }: { locale: Locale }) {
  const t = await getTranslations("shell");
  return (
    <div className="announce">
      <div className="wrap announce-row">
        <p className="announce-text">
          {t("announcement")}
          <span className="announce-extra"> · {t("testShop")}</span>
        </p>
        <div className="announce-tools">
          <Suspense fallback={<span className="shell-tool">{t("language.other")}</span>}>
            <LanguageSwitch locale={locale} label={t("language.other")} ariaLabel={t("language.otherLabel")} />
          </Suspense>
          <ThemeToggle
            labels={{
              toDark: t("theme.toDark"),
              toLight: t("theme.toLight"),
              toDarkLabel: t("theme.toDarkLabel"),
              toLightLabel: t("theme.toLightLabel"),
            }}
          />
        </div>
      </div>
    </div>
  );
}
