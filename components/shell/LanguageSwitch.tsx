"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { Locale } from "@/lib/i18n/config";
import { switchLocaleHref } from "@/lib/i18n/href";

/**
 * Same page in the other language. A plain link, so the page loads fully and the
 * widget boots again in the new language; `?lang=` also sets the cookie.
 */
export function LanguageSwitch({
  locale,
  label,
  ariaLabel,
  className = "shell-tool",
}: {
  locale: Locale;
  label: string;
  ariaLabel: string;
  className?: string;
}) {
  const pathname = usePathname() ?? "/";
  const search = useSearchParams();
  const target: Locale = locale === "mn" ? "en" : "mn";
  const path = pathname.replace(/^\/(mn|en)(?=\/|$)/, "") || "/";
  const href = switchLocaleHref(path, search?.toString() ?? "", target);
  return (
    <a href={href} hrefLang={target} lang={target} className={className} aria-label={ariaLabel}>
      <span aria-hidden="true">{label}</span>
    </a>
  );
}
