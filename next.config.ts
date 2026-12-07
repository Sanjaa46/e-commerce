import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { RENDITION_WIDTHS } from "./lib/media/renditions";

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
  // Fixtures, migrations and Markdown content are read at runtime (seed, reset, help pages),
  // and docs/05's playbook by /lab/scenarios.
  outputFileTracingIncludes: {
    "/**": ["./data/**/*", "./drizzle/**/*", "./node_modules/@libsql/linux-*/**/*", "./docs/05-test-playbook.md"],
  },
  // Nothing resizes pictures at run time (D-019), so sharp and its libvips builds (about
  // 38 MB, glibc and musl) stay out of the standalone server that Next would trace them into.
  outputFileTracingExcludes: {
    // "next-server" is the key Next matches for its own server's trace, where sharp comes in.
    "next-server": ["**/node_modules/sharp/**/*", "**/@img/**/*"],
    "/**": ["**/node_modules/sharp/**/*", "**/@img/**/*"],
  },
  // Pictures are resized once, at build time (lib/media/renditions.ts, D-019); Next's
  // runtime resizer is off and /_next/image answers 404. srcset widths = rendition widths.
  images: {
    loader: "custom",
    loaderFile: "./lib/media/loader.ts",
    imageSizes: RENDITION_WIDTHS.filter((w) => w < 320),
    deviceSizes: RENDITION_WIDTHS.filter((w) => w >= 320),
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Generated pictures keep their names between builds; a week is long enough to help
      // and short enough that a regenerated set shows up without manual purging.
      {
        source: "/media/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
