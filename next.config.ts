import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./lib/i18n/request.ts");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  // Metadata (description, Open Graph, product tags) always lands in <head>, for every
  // user agent: the Voicollo widget and crawler read it at boot (docs/03 §1.4).
  htmlLimitedBots: /.*/,
  // Native SQLite bindings stay outside the server bundle.
  serverExternalPackages: ["@libsql/client", "libsql"],
  // Fixtures, migrations and Markdown content are read at runtime (seed, reset, help pages).
  outputFileTracingIncludes: {
    "/**": ["./data/**/*", "./drizzle/**/*", "./node_modules/@libsql/linux-*/**/*"],
  },
  images: {
    formats: ["image/webp"],
    deviceSizes: [360, 480, 640, 768, 1024, 1280, 1600],
    imageSizes: [64, 96, 128, 200, 256, 320],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
