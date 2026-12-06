import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { THEME_INIT_SCRIPT } from "@/components/shell/theme-script";
import { fontClassNames, fontStackStyle } from "@/lib/fonts";
import { toLocale } from "@/lib/i18n/config";
import "../globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "ТАЛ · Туршилт", template: "%s · ТАЛ · Туршилт" },
  robots: { index: false, follow: false },
};

/** /lab is its own root layout: no storefront shell and never the Voicollo widget (docs/03 §1.1). */
export default async function LabRootLayout({ children }: { children: ReactNode }) {
  const locale = toLocale(await getLocale());
  return (
    <html lang={locale} className={fontClassNames} style={fontStackStyle} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="lab-body">{children}</body>
    </html>
  );
}
