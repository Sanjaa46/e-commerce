import "server-only";
import { feedCatalog } from "@/lib/feeds/catalog";
import { jsonItem } from "@/lib/feeds/formats";
import { isSimple, type FeedProduct } from "@/lib/feeds/model";
import { faq } from "@/lib/content/content";
import { logOutbound, usableTarget } from "@/lib/lab/outbound";
import { LAB_SETTING, labSetting, maskSecret } from "@/lib/lab/settings";
import { voicolloApiUrl } from "./config";

/*
 * The client for Voicollo's public API (docs/03 §2.4, §3, §6.2, §9): the catalog
 * pushed in calls of at most 500 items with an Idempotency-Key, a stock-only push, an
 * order's status, a customer made at signup, and the FAQ. Every call is logged for
 * /lab with the key masked; answers are read defensively, as docs/03 gives their
 * per-row codes (`name_required`, `price_invalid`, …) but not their full shape.
 */

export const BULK_LIMIT = 500;

export async function publicApi(): Promise<{
  base: string | null;
  key: string | null;
  keySource: "lab" | "env" | "none";
}> {
  const base = await voicolloApiUrl();
  const fromLab = await labSetting(LAB_SETTING.voicolloApiKey);
  const fromEnv = process.env.VOICOLLO_API_KEY?.trim() || null;
  return { base, key: fromLab ?? fromEnv, keySource: fromLab ? "lab" : fromEnv ? "env" : "none" };
}

export type ApiCall = { ok: boolean; status: number | null; body: unknown; error: string | null };

async function call(
  kind: string,
  method: "POST" | "PATCH" | "PUT",
  path: string,
  payload: unknown,
  extra: Record<string, string> = {},
  note?: string,
): Promise<ApiCall> {
  const api = await publicApi();
  const url = api.base ? `${api.base}/public-api/v1${path}` : `—/public-api/v1${path}`;
  const problem = !api.base ? "no_api_url" : !api.key ? "no_api_key" : !usableTarget(api.base) ? "bad_api_url" : null;
  if (problem) {
    await logOutbound({ kind, method, url, error: problem, note });
    return { ok: false, status: null, body: null, error: problem };
  }
  const body = JSON.stringify(payload);
  const headers: Record<string, string> = {
    authorization: `Bearer ${api.key}`,
    "content-type": "application/json",
    accept: "application/json",
    "user-agent": "TAL test shop",
    ...extra,
  };
  const started = performance.now();
  let status: number | null = null;
  let text: string | null = null;
  let error: string | null = null;
  try {
    const response = await fetch(url, {
      method,
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    status = response.status;
    text = await response.text().catch(() => null);
  } catch (e) {
    error = e instanceof Error ? (e.name === "TimeoutError" ? "timeout" : e.message.slice(0, 200)) : "failed";
  }
  await logOutbound({
    kind,
    method,
    url,
    requestHeaders: { ...headers, authorization: `Bearer ${maskSecret(api.key!) ?? "••••"}` },
    requestBody: body,
    status,
    durationMs: Math.round(performance.now() - started),
    responseBody: text,
    error,
    note,
  });
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { ok: status !== null && status >= 200 && status < 300, status, body: parsed, error };
}

// ── Catalog: POST /products/bulk ─────────────────────────────────────────────

/** Only what a stock-only push changes: `sku` and `stock` (per variant); uncounted stock is not sent. */
export function stockItem(p: FeedProduct): Record<string, unknown> | null {
  if (isSimple(p)) {
    const stock = p.variants[0]!.stock;
    return stock === null ? null : { sku: p.sku, stock };
  }
  const counted = p.variants.filter((v) => v.stock !== null).map((v) => ({ sku: v.sku, stock: v.stock! }));
  return counted.length ? { sku: p.sku, variants: counted } : null;
}

export type RowResult = { sku: string | null; ok: boolean; code: string | null; message: string | null };
export type PushCall = {
  idempotencyKey: string;
  items: number;
  status: number | null;
  ok: boolean;
  error: string | null;
  rows: RowResult[];
};

const OK_WORDS = new Set(["ok", "created", "updated", "unchanged", "success"]);

/** Per-row results, wherever the answer keeps them (`results`, `items` or `rows`). */
export function readRows(body: unknown, sent: { sku?: unknown }[]): RowResult[] {
  const list = Array.isArray(body)
    ? body
    : body && typeof body === "object"
      ? ((body as Record<string, unknown>).results ??
        (body as Record<string, unknown>).items ??
        (body as Record<string, unknown>).rows)
      : null;
  if (!Array.isArray(list)) return [];
  return list.map((entry: Record<string, unknown>, i) => {
    const err = entry.error as Record<string, unknown> | string | undefined;
    const errors = Array.isArray(entry.errors) ? (entry.errors as unknown[]) : [];
    const firstError = errors[0] as Record<string, unknown> | string | undefined;
    const code =
      (typeof err === "object" ? (err?.code as string) : err) ??
      (entry.code as string | undefined) ??
      (typeof firstError === "object" ? (firstError?.code as string) : firstError) ??
      null;
    const index = typeof entry.index === "number" ? entry.index : i;
    const statusWord = typeof entry.status === "string" ? entry.status.toLowerCase() : null;
    const ok = typeof entry.ok === "boolean" ? entry.ok : statusWord ? OK_WORDS.has(statusWord) : !code;
    return {
      sku: (entry.sku as string | undefined) ?? (sent[index]?.sku as string | undefined) ?? null,
      ok,
      code: code ?? null,
      message:
        (typeof err === "object" ? (err?.message as string) : null) ?? (entry.message as string | undefined) ?? null,
    };
  });
}

export async function pushProducts(options: { stockOnly?: boolean; chunkSize?: number; now?: Date } = {}) {
  const catalog = await feedCatalog();
  const items = options.stockOnly
    ? catalog.map(stockItem).filter((i): i is Record<string, unknown> => i !== null)
    : catalog.map(jsonItem);
  const size = Math.max(1, Math.min(options.chunkSize ?? BULK_LIMIT, BULK_LIMIT));
  const stamp = (options.now ?? new Date()).toISOString().replace(/\.\d{3}Z$/, "Z");
  const calls: PushCall[] = [];
  for (let start = 0, n = 1; start < items.length; start += size, n++) {
    const chunk = items.slice(start, start + size);
    const idempotencyKey = `tal-${options.stockOnly ? "stock" : "sync"}-${stamp}-p${n}`;
    const result = await call(
      options.stockOnly ? "public_api.stock" : "public_api.products",
      "POST",
      "/products/bulk",
      { items: chunk },
      { "idempotency-key": idempotencyKey },
      `${chunk.length} items · ${idempotencyKey}`,
    );
    calls.push({
      idempotencyKey,
      items: chunk.length,
      status: result.status,
      ok: result.ok,
      error: result.error,
      rows: readRows(result.body, chunk),
    });
    if (result.error === "no_api_url" || result.error === "no_api_key" || result.error === "bad_api_url") break;
  }
  return { items: items.length, calls };
}

// ── Orders, customers and the FAQ ────────────────────────────────────────────

/** The statuses the back office can set on a chat order. */
export const VOICOLLO_ORDER_STATUSES = ["confirmed", "packing", "shipped", "delivered", "cancelled"] as const;

/** PATCH /orders/{id}: the shop moves a chat order on; Voicollo tells the customer in the chat (docs/03 §3). */
export function patchOrderStatus(voicolloOrderId: string, status: string) {
  return call(
    "public_api.order",
    "PATCH",
    `/orders/${encodeURIComponent(voicolloOrderId)}`,
    { status },
    {},
    `${voicolloOrderId} → ${status}`,
  );
}

/** POST /customers at signup, when /lab turns it on (docs/03 §9); identity then lands on the same customer. */
export function createCustomer(c: {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  marketingConsent: boolean;
}) {
  return call(
    "public_api.customer",
    "POST",
    "/customers",
    { external_id: c.id, name: c.name, phone: c.phone, email: c.email, marketing_consent: c.marketingConsent },
    {},
    c.id,
  );
}

export async function signupCreatesCustomer(): Promise<boolean> {
  return (await labSetting(LAB_SETTING.signupCustomers)) === "1";
}

/** PUT /faq: the help centre's answers, in Mongolian with the English alongside (docs/03 §6.2). */
export function faqItems() {
  return faq().map((f) => ({
    external_id: f.id,
    topic: f.topic,
    question: f.q.mn,
    answer: f.a.mn,
    translations: { en: { question: f.q.en, answer: f.a.en } },
  }));
}

export function putFaq() {
  const items = faqItems();
  return call("public_api.faq", "PUT", "/faq", { items }, {}, `${items.length} answers`);
}
