import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Olzii } from "@/components/ornaments/Olzii";
import { Stitch } from "@/components/ornaments/Stitch";
import { ChatButton } from "@/components/voicollo/ChatButton";
import { toLocale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";

export default async function NotFound() {
  const locale = toLocale(await getLocale());
  const t = await getTranslations("notFound");
  return (
    <section className="wrap empty-state" aria-labelledby="nf-title">
      <Olzii size={88} />
      <p className="eyebrow">{t("eyebrow")}</p>
      <h1 id="nf-title" className="t-h1">
        {t("title")}
      </h1>
      <Stitch className="mx-auto" />
      <p className="empty-state-body">{t("body")}</p>
      <div className="empty-state-actions">
        <Link href={localeHref("/", locale)} className="btn btn-ink">
          {t("home")}
        </Link>
        <Link href={localeHref("/catalog", locale)} className="btn btn-line">
          {t("catalog")}
        </Link>
        <ChatButton label={t("chat")} className="btn btn-ghost" />
      </div>
    </section>
  );
}
