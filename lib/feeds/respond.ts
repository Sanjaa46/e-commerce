import "server-only";
import { LAB_SETTING, labSetting } from "@/lib/lab/settings";
import { siteUrl } from "@/lib/site";
import { feedCatalog } from "./catalog";
import { jsonFeed } from "./formats";
import type { FeedProduct } from "./model";

/*
 * Responses shared by the feed routes, and the broken answers Voicollo must survive
 * (docs/03 §2.2): an HTML page, an empty list, too little of the catalog, a minute's
 * wait, a server error. /lab can make /feeds/products.json answer any of them.
 */

const HEADERS = { "cache-control": "no-store", "x-robots-tag": "noindex" };

export function feedResponse(
  body: string | Uint8Array<ArrayBuffer>,
  contentType: string,
  extra: HeadersInit = {},
): Response {
  return new Response(body, { headers: { "content-type": contentType, ...HEADERS, ...extra } });
}

export function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...HEADERS },
  });
}

export const FEED_BREAKS = ["html", "empty", "half", "slow", "error"] as const;
export type FeedBreak = (typeof FEED_BREAKS)[number];

export async function feedBreak(): Promise<FeedBreak | null> {
  const value = await labSetting(LAB_SETTING.feedBreak);
  return (FEED_BREAKS as readonly string[]).includes(value ?? "") ? (value as FeedBreak) : null;
}

/** A little under half: more than half of what Voicollo knows would go, which it must refuse to hide. */
export function underHalf(products: FeedProduct[]): FeedProduct[] {
  return products.slice(0, Math.max(0, Math.floor(products.length / 2) - 5));
}

export const SLOW_FEED_MS = 60_000;

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

export async function brokenFeed(mode: FeedBreak, request: Request): Promise<Response> {
  switch (mode) {
    case "html":
      return feedResponse(
        `<!doctype html><html lang="mn"><head><meta charset="utf-8"><title>Түр засвартай</title></head><body><h1>Сайт түр засвартай байна</h1><p>Дараа дахин оролдоно уу. ${siteUrl()}</p></body></html>`,
        "text/html; charset=utf-8",
      );
    case "empty":
      return jsonResponse({ products: [] });
    case "half":
      return jsonResponse(jsonFeed(underHalf(await feedCatalog())));
    case "error":
      return jsonResponse({ error: "Internal Server Error" }, 500);
    case "slow":
      await wait(SLOW_FEED_MS, request.signal);
      return jsonResponse(jsonFeed(await feedCatalog()));
  }
}
