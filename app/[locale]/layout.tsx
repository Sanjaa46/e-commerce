import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { CartProvider } from "@/components/cart/CartContext";
import { StitchObserver } from "@/components/ornaments/StitchObserver";
import { AnnouncementBar } from "@/components/shell/AnnouncementBar";
import { Footer } from "@/components/shell/Footer";
import { Header } from "@/components/shell/Header";
import { THEME_INIT_SCRIPT } from "@/components/shell/theme-script";
import { VoicolloBridge } from "@/components/voicollo/VoicolloBridge";
import { VoicolloWidget } from "@/components/voicollo/VoicolloWidget";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { currentCustomer } from "@/lib/auth/session";
import { readCart } from "@/lib/cart/cart";
import { fontClassNames, fontStackStyle } from "@/lib/fonts";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/site";
import { widgetCorner, widgetPlan } from "@/lib/voicollo/config";
import { identityFor } from "@/lib/voicollo/identity";
import "../globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: isLocale(locale) ? locale : "mn", namespace: "meta" });
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: t("title"), template: `%s · ${t("siteName")}` },
    description: t("description"),
    applicationName: t("siteName"),
    openGraph: { siteName: t("siteName"), locale: locale === "en" ? "en_US" : "mn_MN", type: "website" },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F3EDE3" },
    { media: "(prefers-color-scheme: dark)", color: "#15141B" },
  ],
  colorScheme: "light dark",
};

export default async function StorefrontLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  setRequestLocale(locale);

  const [t, messages, cart, plan, corner, customer] = await Promise.all([
    getTranslations("shell"),
    getMessages(),
    readCart(locale),
    widgetPlan(),
    widgetCorner(),
    currentCustomer(),
  ]);
  // Signed on the server for a logged-in customer (docs/03 §1.2); null otherwise.
  const identity = await identityFor(customer, plan);
  // Client components only need the shell strings; the rest stays on the server.
  const clientMessages = {
    shell: messages.shell,
    common: messages.common,
    cart: messages.cart,
    product: messages.product,
  };
  const cartMessages = await getTranslations("cart");

  return (
    <html
      lang={locale}
      className={fontClassNames}
      style={fontStackStyle}
      data-widget-corner={corner}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <NextIntlClientProvider messages={clientMessages}>
          <CartProvider
            initial={cart}
            locale={locale}
            messages={{
              added: cartMessages.raw("added") as string,
              updated: cartMessages("updated"),
              failed: cartMessages("errors.generic"),
            }}
          >
            <a className="skip-link" href="#main">
              {t("skip")}
            </a>
            <AnnouncementBar locale={locale} />
            <Header locale={locale} />
            <main id="main" tabIndex={-1}>
              {children}
            </main>
            <Footer locale={locale} />
            <CartDrawer locale={locale} />
            <StitchObserver />
            <VoicolloBridge enabled={plan.render} identity={identity.sub} />
          </CartProvider>
        </NextIntlClientProvider>
        <VoicolloWidget plan={plan} identityToken={identity.token} />
      </body>
    </html>
  );
}
