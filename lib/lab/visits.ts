import { and, count, desc, eq, gte, lt, ne, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { visits } from "@/lib/db/schema";

/*
 * Campaign visits for /lab/analytics (docs/03 §9): the chat's «Үзэх» button opens
 * product pages with `utm_source=chatbridge&utm_medium=<channel>`. The middleware
 * records every storefront page view that carries a utm_source — the page itself,
 * not prefetches — and keeps the newest few thousand.
 */

export const CHAT_SOURCE = "chatbridge";
const KEEP = 5000;

export type Utm = { source: string; medium: string | null; campaign: string | null; content: string | null };

const clean = (value: string | null) => (value ? value.trim().slice(0, 100) || null : null);

export function utmFrom(params: URLSearchParams): Utm | null {
  const source = clean(params.get("utm_source"));
  if (!source) return null;
  return {
    source: source.toLowerCase(),
    medium: clean(params.get("utm_medium"))?.toLowerCase() ?? null,
    campaign: clean(params.get("utm_campaign")),
    content: clean(params.get("utm_content")),
  };
}

/**
 * A page view a person (or the chat's in-app browser) asked for — not a prefetch or a
 * client-side navigation. Next strips its own RSC and prefetch headers before the
 * middleware runs, so the browser's Fetch Metadata decides: those requests are
 * fetches (`Sec-Fetch-Dest: empty`), a page view is a `document`.
 */
export function isPageView(headers: Headers): boolean {
  const purpose = headers.get("sec-purpose") ?? headers.get("purpose");
  if (purpose && /prefetch/i.test(purpose)) return false;
  const destination = headers.get("sec-fetch-dest");
  return !destination || destination === "document";
}

export async function recordVisit(path: string, utm: Utm, at = new Date()) {
  const db = getDb();
  const [row] = await db
    .insert(visits)
    .values({
      at,
      path: path.slice(0, 300),
      utmSource: utm.source,
      utmMedium: utm.medium,
      utmCampaign: utm.campaign,
      utmContent: utm.content,
    })
    .returning({ id: visits.id });
  if (row && row.id % 100 === 0) await db.delete(visits).where(lt(visits.id, row.id - KEEP));
}

const DAY = 24 * 60 * 60 * 1000;

export type VisitStats = {
  total: number;
  day: number;
  week: number;
  byMedium: { medium: string | null; n: number }[];
  byPath: { path: string; n: number }[];
  recent: (typeof visits.$inferSelect)[];
  otherSources: { source: string | null; n: number }[];
};

/** What /lab/analytics shows: chat visits in total, in the last day and week, by channel and page. */
export async function chatVisitStats(now = new Date()): Promise<VisitStats> {
  const db = getDb();
  const chat = eq(visits.utmSource, CHAT_SOURCE);
  const [total, day, week, byMedium, byPath, recent, otherSources] = await Promise.all([
    db.select({ n: count() }).from(visits).where(chat).get(),
    db
      .select({ n: count() })
      .from(visits)
      .where(and(chat, gte(visits.at, new Date(now.getTime() - DAY))))
      .get(),
    db
      .select({ n: count() })
      .from(visits)
      .where(and(chat, gte(visits.at, new Date(now.getTime() - 7 * DAY))))
      .get(),
    db
      .select({ medium: visits.utmMedium, n: count() })
      .from(visits)
      .where(chat)
      .groupBy(visits.utmMedium)
      .orderBy(desc(count()), visits.utmMedium),
    db
      .select({ path: visits.path, n: count() })
      .from(visits)
      .where(chat)
      .groupBy(visits.path)
      .orderBy(desc(count()), visits.path)
      .limit(10),
    db.select().from(visits).where(chat).orderBy(desc(visits.id)).limit(20),
    db
      .select({ source: visits.utmSource, n: count() })
      .from(visits)
      .where(ne(visits.utmSource, CHAT_SOURCE))
      .groupBy(visits.utmSource)
      .orderBy(desc(count()))
      .limit(10),
  ]);
  return {
    total: total?.n ?? 0,
    day: day?.n ?? 0,
    week: week?.n ?? 0,
    byMedium,
    byPath,
    recent,
    otherSources,
  };
}

/** For tests and the reset: how many visits a source has. */
export async function visitCount(source = CHAT_SOURCE): Promise<number> {
  const row = await getDb()
    .select({ n: sql<number>`count(*)` })
    .from(visits)
    .where(eq(visits.utmSource, source))
    .get();
  return row?.n ?? 0;
}
