import { logged } from "@/lib/lab/inbound";
import { siteUrl } from "@/lib/site";

// Per request: the Sitemap line must carry the running server's SITE_URL, not the build machine's.
export const dynamic = "force-dynamic";

/** docs/03 §6.1, verbatim: only VoicolloBot may crawl; search engines are kept out. Every read is logged (§0). */
export function GET(request: Request) {
  return logged("crawl", request, async () => robots());
}

function robots() {
  const body = `User-agent: VoicolloBot
Allow: /
Disallow: /cart
Disallow: /checkout
Disallow: /account
Disallow: /lab
Disallow: /admin
Disallow: /api/
Crawl-delay: 1
Sitemap: ${siteUrl()}/sitemap.xml

User-agent: *
Disallow: /
`;
  return new Response(body, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" },
  });
}
