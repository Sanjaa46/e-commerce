import "server-only";
import { feedCatalog } from "@/lib/feeds/catalog";
import { jsonItem } from "@/lib/feeds/formats";
import { isSimple, type FeedProduct } from "@/lib/feeds/model";
import { faq } from "@/lib/content/content";
import { logOutbound, usableTarget } from "@/lib/lab/outbound";
import { LAB_SETTING, labSetting, maskSecret } from "@/lib/lab/settings";
import { voicolloApiUrl } from "./config";

/*
 * The client for Voicollo's Public API, held to its own OpenAPI document
 * (docs/voicollo-public-api.json, D-071): the catalog pushed in calls of at most 500 items
 * with an Idempotency-Key, a stock-only push, the FAQ, an order's status and a customer
 * made at signup. Every request body has `additionalProperties: false` there, so one
 * unknown field is a 422 for the whole call; tests/unit/public-api.test.ts checks every
 * body against the contract. Every call is logged for /lab with the key masked, and a
 * refusal's reason (a problem's code, or FastAPI's first 422 mistake) goes into the log line.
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

export type ApiCall = {
  ok: boolean;
  status: number | null;
  body: unknown;
  /** The call did not get an answer: not configured (`no_api_url`, …), `timeout`, or the network's error. */
  error: string | null;
  /** Why Voicollo said no, in one line (see reasonOf). */
  reason: string | null;
};

/**
 * One line on why Voicollo said no: FastAPI's first 422 mistake and how many more
 * (`body.items.0.external_id: Extra inputs are not permitted (+119)`), or a problem's
 * `code` and `detail` (application/problem+json, e.g. `insufficient_scope: …`).
 */
export function reasonOf(body: unknown): string | null {
  if (typeof body === "string") {
    const line = body.trim().split("\n")[0]!.trim();
    return line && !line.startsWith("<") ? line.slice(0, 200) : null;
  }
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (Array.isArray(b.detail)) {
    const all = b.detail as { loc?: unknown; msg?: unknown }[];
    const first = all[0];
    if (!first) return null;
    const where = Array.isArray(first.loc) ? first.loc.join(".") : "";
    const what = typeof first.msg === "string" ? first.msg : "invalid";
    return `${where ? `${where}: ` : ""}${what}${all.length > 1 ? ` (+${all.length - 1})` : ""}`.slice(0, 300);
  }
  const code = typeof b.code === "string" ? b.code : null;
  const detail = typeof b.detail === "string" ? b.detail : typeof b.title === "string" ? b.title : null;
  const line = [code, detail].filter(Boolean).join(": ");
  return line ? line.slice(0, 300) : null;
}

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
    return { ok: false, status: null, body: null, error: problem, reason: null };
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
  let retryAfter: string | null = null;
  try {
    const response = await fetch(url, {
      method,
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    status = response.status;
    retryAfter = response.headers.get("retry-after");
    text = await response.text().catch(() => null);
  } catch (e) {
    error = e instanceof Error ? (e.name === "TimeoutError" ? "timeout" : e.message.slice(0, 200)) : "failed";
  }
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  const ok = status !== null && status >= 200 && status < 300;
  const said = ok || status === null ? null : reasonOf(parsed);
  const wait = !ok && retryAfter ? `Retry-After ${retryAfter}` : null;
  const reason = said && wait ? `${said} (${wait})` : (said ?? wait);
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
    note: [note, reason].filter(Boolean).join(" · ") || null,
  });
  return { ok, status, body: parsed, error, reason };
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

/** One row of Voicollo's BulkOut: `key` is the product's `sku` or the FAQ's question. */
export type RowResult = {
  index: number;
  key: string | null;
  action: "created" | "updated" | "unchanged" | "error";
  code: string | null;
  params: Record<string, unknown> | null;
};
export type BulkTotals = { created: number; updated: number; unchanged: number; errors: number };
export type BulkCall = {
  idempotencyKey: string;
  items: number;
  status: number | null;
  ok: boolean;
  error: string | null;
  reason: string | null;
  totals: BulkTotals | null;
  rows: RowResult[];
};

const ACTIONS = new Set<RowResult["action"]>(["created", "updated", "unchanged", "error"]);

/** BulkOut: the four counts and a row per item sent (`index`, `key`, `action`, `error_code`, `error_params`). */
export function readBulk(
  body: unknown,
  sent: { sku?: unknown; question?: unknown }[],
): { totals: BulkTotals | null; rows: RowResult[] } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { totals: null, rows: [] };
  const b = body as Record<string, unknown>;
  const counts = [b.created, b.updated, b.unchanged, b.errors];
  const totals = counts.every((n) => typeof n === "number")
    ? {
        created: b.created as number,
        updated: b.updated as number,
        unchanged: b.unchanged as number,
        errors: b.errors as number,
      }
    : null;
  const results = Array.isArray(b.results) ? (b.results as Record<string, unknown>[]) : [];
  const rows = results.map((entry, i): RowResult => {
    const index = typeof entry.index === "number" ? entry.index : i;
    const code = typeof entry.error_code === "string" ? entry.error_code : null;
    const action = ACTIONS.has(entry.action as RowResult["action"])
      ? (entry.action as RowResult["action"])
      : code
        ? "error"
        : "unchanged";
    const own = sent[index]?.sku ?? sent[index]?.question;
    return {
      index,
      key: typeof entry.key === "string" ? entry.key : typeof own === "string" ? own : null,
      action,
      code,
      params:
        entry.error_params && typeof entry.error_params === "object"
          ? (entry.error_params as Record<string, unknown>)
          : null,
    };
  });
  return { totals, rows };
}

const stampOf = (now?: Date) => (now ?? new Date()).toISOString().replace(/\.\d{3}Z$/, "Z");
/** A call that fails like this fails the same for the parts after it, so they are not sent. */
const STOPS = (r: ApiCall) =>
  r.error === "no_api_url" ||
  r.error === "no_api_key" ||
  r.error === "bad_api_url" ||
  r.status === 401 ||
  r.status === 403 ||
  r.status === 429;

/** Items in parts of at most 500 (ProductsBulkIn, FaqBulkIn), one Idempotency-Key per part. */
async function bulk(
  kind: string,
  method: "POST" | "PUT",
  path: string,
  items: Record<string, unknown>[],
  options: { prefix: string; label: string; chunkSize?: number; now?: Date },
): Promise<BulkCall[]> {
  const size = Math.max(1, Math.min(options.chunkSize ?? BULK_LIMIT, BULK_LIMIT));
  const stamp = stampOf(options.now);
  const calls: BulkCall[] = [];
  for (let start = 0, n = 1; start < items.length; start += size, n++) {
    const chunk = items.slice(start, start + size);
    const idempotencyKey = `tal-${options.prefix}-${stamp}-p${n}`;
    const result = await call(
      kind,
      method,
      path,
      { items: chunk },
      { "idempotency-key": idempotencyKey },
      `${chunk.length} ${options.label} · ${idempotencyKey}`,
    );
    calls.push({
      idempotencyKey,
      items: chunk.length,
      status: result.status,
      ok: result.ok,
      error: result.error,
      reason: result.reason,
      ...readBulk(result.body, chunk),
    });
    if (STOPS(result)) break;
  }
  return calls;
}

export async function pushProducts(options: { stockOnly?: boolean; chunkSize?: number; now?: Date } = {}) {
  const catalog = await feedCatalog();
  const items = options.stockOnly
    ? catalog.map(stockItem).filter((i): i is Record<string, unknown> => i !== null)
    : catalog.map(jsonItem);
  const calls = await bulk(
    options.stockOnly ? "public_api.stock" : "public_api.products",
    "POST",
    "/products/bulk",
    items,
    {
      prefix: options.stockOnly ? "stock" : "sync",
      label: "items",
      chunkSize: options.chunkSize,
      now: options.now,
    },
  );
  return { items: items.length, calls };
}

// ── The FAQ: PUT /faq ────────────────────────────────────────────────────────

/**
 * The help centre's answers as FaqItemIn, `{ question, answer, status }` and nothing else:
 * the Mongolian pairs, then the English ones, each on its own, as the API has no
 * translations (D-071). Voicollo matches a question ignoring case and spacing, so a second
 * push replaces the same 80 answers rather than adding to them.
 */
export function faqItems(): { question: string; answer: string; status: "approved" }[] {
  const all = faq();
  return (["mn", "en"] as const).flatMap((lang) =>
    all.map((f) => ({ question: f.q[lang], answer: f.a[lang], status: "approved" as const })),
  );
}

export async function putFaq(options: { chunkSize?: number; now?: Date } = {}) {
  const items = faqItems();
  const calls = await bulk("public_api.faq", "PUT", "/faq", items, {
    prefix: "faq",
    label: "answers (mn + en)",
    chunkSize: options.chunkSize,
    now: options.now,
  });
  return { items: items.length, calls };
}

// ── Orders and customers ─────────────────────────────────────────────────────

/** OrderStatusIn's statuses, in the order a shop's flow moves through them. */
export const VOICOLLO_ORDER_STATUSES = ["confirmed", "paid", "fulfilling", "shipped", "delivered", "canceled"] as const;

/**
 * PATCH /orders/{order_id} (a uuid): the shop moves a chat order on and Voicollo tells the
 * customer in the chat (docs/03 §3); a move the flow does not allow is 409 order_invalid_transition.
 */
export function patchOrderStatus(voicolloOrderId: string, status: (typeof VOICOLLO_ORDER_STATUSES)[number]) {
  return call(
    "public_api.order",
    "PATCH",
    `/orders/${encodeURIComponent(voicolloOrderId)}`,
    { status },
    {},
    `${voicolloOrderId} → ${status}`,
  );
}

/**
 * CustomerCreate (docs/03 §9). It has no field for the site's own id or for consent, so
 * both go in `attributes` (merged, free-form), and a consenting customer also gets the tag
 * `marketing-consent`, which a broadcast's segment can pick (D-071).
 */
export function customerBody(c: {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  marketingConsent: boolean;
}) {
  return {
    display_name: c.name,
    phone: c.phone,
    email: c.email,
    tags: c.marketingConsent ? ["marketing-consent"] : [],
    attributes: { external_id: c.id, marketing_consent: c.marketingConsent },
  };
}

/** POST /customers at signup, when /lab turns it on. */
export function createCustomer(c: Parameters<typeof customerBody>[0]) {
  return call("public_api.customer", "POST", "/customers", customerBody(c), {}, c.id);
}

export async function signupCreatesCustomer(): Promise<boolean> {
  return (await labSetting(LAB_SETTING.signupCustomers)) === "1";
}
