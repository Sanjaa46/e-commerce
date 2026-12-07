import { statSync } from "node:fs";
import path from "node:path";
import { getSnapshot, isListed } from "@/lib/catalog/data";
import { articleSlugs, COMPANY_PAGES, HELP_TOPICS } from "@/lib/content/content";
import { helpOverrides, RETIRABLE_TOPICS } from "@/lib/content/overrides";
import { loadFixtures, dataDir } from "@/lib/fixtures/load";
import { logged } from "@/lib/lab/inbound";
import { siteUrl } from "@/lib/site";
import { getServices, getStores } from "@/lib/stores/data";

export const dynamic = "force-dynamic";

/*
 * docs/03 §6.1: help centre, journal, stores, services, about, contact, legal,
 * collections and product pages — each in Mongolian and (?lang=en) English, with
 * hreflang alternates. Hidden, draft and test products are left out, and so are help
 * pages retired from /lab. A page /lab edited (or restored) carries that time as its
 * <lastmod>, so Voicollo re-reads exactly that page (playbook N-03).
 */
type Entry = { path: string; lastmod?: Date };

const latest = (...dates: (Date | undefined)[]) =>
  dates.reduce<Date | undefined>((a, b) => (!b ? a : !a || b > a ? b : a), undefined);

function fileDate(relative: string): Date | undefined {
  try {
    return statSync(path.join(dataDir(), relative)).mtime;
  } catch {
    return undefined;
  }
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** Every read is logged for /lab (docs/03 §0), like the rest of what Voicollo fetches. */
export function GET(request: Request) {
  return logged("crawl", request, sitemap);
}

async function sitemap() {
  const base = siteUrl();
  const [snapshot, services, stores, overrides] = await Promise.all([
    getSnapshot(),
    getServices(),
    getStores(),
    helpOverrides().catch(() => []),
  ]);
  const override = new Map(overrides.map((o) => [o.key.replace(/^help\//, ""), o]));
  // The help centre lists its pages, so it changes when one is retired or brought back —
  // not when a page's text is edited (its title and summary stay).
  const helpChanged = overrides.find((o) =>
    (RETIRABLE_TOPICS as readonly string[]).includes(o.key.slice(5)),
  )?.updatedAt;
  const legalPath: Record<string, string> = {
    about: "/about",
    contact: "/contact",
    terms: "/legal/terms",
    privacy: "/legal/privacy",
  };
  const entries: Entry[] = [
    { path: "/" },
    { path: "/help", lastmod: latest(fileDate("faq.json"), helpChanged) },
    ...HELP_TOPICS.filter((t) => !override.get(t)?.retired).map((t) => ({
      path: `/help/${t}`,
      lastmod: latest(fileDate(`pages/help/${t}.mn.md`), override.get(t)?.updatedAt),
    })),
    { path: "/journal" },
    ...articleSlugs().map((s) => ({ path: `/journal/${s}`, lastmod: fileDate(`articles/${s}.mn.md`) })),
    { path: "/stores" },
    ...stores.map((s) => ({ path: `/stores/${s.slug}` })),
    { path: "/services" },
    ...services.map((s) => ({ path: `/services/${s.slug}` })),
    ...COMPANY_PAGES.map((p) => ({ path: legalPath[p]!, lastmod: fileDate(`pages/${p}.mn.md`) })),
    ...loadFixtures().collections.map((c) => ({ path: `/collections/${c.slug}` })),
    ...snapshot.products
      .filter((p) => isListed(p, snapshot))
      .map((p) => ({ path: `/product/${p.slug}`, lastmod: p.updatedAt })),
  ];
  const urls = entries
    .flatMap((e) => {
      const mn = `${base}${e.path}`;
      const en = `${base}${e.path}${e.path.includes("?") ? "&" : "?"}lang=en`;
      const alternates = `<xhtml:link rel="alternate" hreflang="mn" href="${xml(mn)}"/><xhtml:link rel="alternate" hreflang="en" href="${xml(en)}"/>`;
      // Full W3C datetime: a /lab edit made the same day as a deploy must still move it.
      const lastmod = e.lastmod ? `<lastmod>${e.lastmod.toISOString().replace(/\.\d{3}Z$/, "+00:00")}</lastmod>` : "";
      return [mn, en].map((loc) => `<url><loc>${xml(loc)}</loc>${lastmod}${alternates}</url>`);
    })
    .join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
  return new Response(body, {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300" },
  });
}
