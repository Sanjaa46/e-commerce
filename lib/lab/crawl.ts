import { and, count, desc, eq, gte, like, or } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { inboundCalls } from "@/lib/db/schema";

/*
 * Voicollo's crawler (docs/03 §6.1) is logged like every other request from Voicollo
 * (§0), so a tester can see what a "Бүх сайт" read fetched — and that it never asked
 * for what robots.txt closes (playbook N-01). robots.txt and the sitemap log their own
 * answers; pages are logged by the middleware, which knows only what it decided: a
 * 410, a redirect, or "handed to the page" (status 0 — the page's own status comes
 * later).
 */

export const CRAWLER = /VoicolloBot/i;
export const HANDED_TO_PAGE = 0;
/** robots.txt's Disallow lines for VoicolloBot. */
export const CLOSED_PATHS = ["/cart", "/checkout", "/account", "/lab", "/admin", "/api/"] as const;

export const isCrawler = (userAgent: string | null) => Boolean(userAgent && CRAWLER.test(userAgent));

export function isClosedPath(path: string): boolean {
  return CLOSED_PATHS.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p || path.startsWith(`${p}/`)));
}

/** The status the middleware's answer stands for: its own, or "handed to the page". */
export function middlewareStatus(response: Response): number {
  if (response.headers.has("x-middleware-rewrite") || response.headers.has("x-middleware-next")) return HANDED_TO_PAGE;
  return response.status;
}

export async function logCrawl(request: Request, status: number) {
  const url = new URL(request.url);
  await getDb()
    .insert(inboundCalls)
    .values({
      at: new Date(),
      channel: "crawl",
      method: request.method,
      path: url.pathname.slice(0, 300),
      query: url.search.slice(1, 500) || null,
      status,
      durationMs: 0,
      userAgent: request.headers.get("user-agent")?.slice(0, 200) ?? null,
      note: isClosedPath(url.pathname) ? "closed by robots.txt" : null,
    });
}

const DAY = 24 * 60 * 60 * 1000;

export type CrawlStats = {
  robotsAt: Date | null;
  sitemapAt: Date | null;
  day: number;
  closed: (typeof inboundCalls.$inferSelect)[];
  recent: (typeof inboundCalls.$inferSelect)[];
};

/** For /lab: the crawler's last reads of robots.txt and the sitemap, its pages in a day, and anything closed it asked for. */
export async function crawlStats(now = new Date()): Promise<CrawlStats> {
  const db = getDb();
  const crawl = eq(inboundCalls.channel, "crawl");
  const bot = like(inboundCalls.userAgent, "%VoicolloBot%");
  const [robots, sitemap, day, closed, recent] = await Promise.all([
    db
      .select({ at: inboundCalls.at })
      .from(inboundCalls)
      .where(and(crawl, bot, eq(inboundCalls.path, "/robots.txt")))
      .orderBy(desc(inboundCalls.id))
      .limit(1)
      .get(),
    db
      .select({ at: inboundCalls.at })
      .from(inboundCalls)
      .where(and(crawl, bot, eq(inboundCalls.path, "/sitemap.xml")))
      .orderBy(desc(inboundCalls.id))
      .limit(1)
      .get(),
    db
      .select({ n: count() })
      .from(inboundCalls)
      .where(and(crawl, bot, gte(inboundCalls.at, new Date(now.getTime() - DAY))))
      .get(),
    db
      .select()
      .from(inboundCalls)
      .where(
        and(
          crawl,
          bot,
          or(
            ...CLOSED_PATHS.map((p) =>
              p.endsWith("/")
                ? like(inboundCalls.path, `${p}%`)
                : or(eq(inboundCalls.path, p), like(inboundCalls.path, `${p}/%`)),
            ),
          ),
        ),
      )
      .orderBy(desc(inboundCalls.id))
      .limit(20),
    db.select().from(inboundCalls).where(crawl).orderBy(desc(inboundCalls.id)).limit(30),
  ]);
  return { robotsAt: robots?.at ?? null, sitemapAt: sitemap?.at ?? null, day: day?.n ?? 0, closed, recent };
}
