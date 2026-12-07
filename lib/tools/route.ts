import "server-only";
import { lt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { toolCalls } from "@/lib/db/schema";
import { secretMatches, siteSecret } from "@/lib/lab/site-secrets";

/*
 * What every /api/tools/v1 tool shares (docs/03 §4): `Authorization: Bearer
 * <TOOLS_TOKEN>`, small JSON answers in Mongolian, and a log line per call for
 * /lab/tool-calls with the parameters, status, duration and size — never the token.
 */

export type ToolName =
  | "get_site_order_status"
  | "get_store_stock"
  | "get_delivery_quote"
  | "get_size_advice"
  | "get_stores"
  | "check_promo_code"
  | "request_callback"
  | "get_loyalty_points"
  | "unknown";

export function toolJson(value: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export async function toolAuth(request: Request): Promise<"ok" | "missing" | "wrong" | "unconfigured"> {
  const token = (await siteSecret("toolsToken")).value;
  if (!token) return "unconfigured";
  const header = request.headers.get("authorization")?.trim() ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) return "missing";
  return secretMatches(match[1], token) ? "ok" : "wrong";
}

/** Query-string parameters, and for POST a JSON or form body on top. */
export async function toolParams(request: Request): Promise<Record<string, string>> {
  const params: Record<string, string> = Object.fromEntries(new URL(request.url).searchParams);
  if (request.method !== "POST") return params;
  const type = request.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/json")) {
      const body = (await request.json()) as Record<string, unknown>;
      if (body && typeof body === "object") {
        for (const [k, v] of Object.entries(body)) if (v !== null && v !== undefined) params[k] = String(v);
      }
    } else if (type.includes("form")) {
      for (const [k, v] of await request.formData()) if (typeof v === "string") params[k] = v;
    }
  } catch {
    // A body that does not parse leaves only the query parameters.
  }
  return params;
}

const KEEP = 5000;

export async function runTool(
  tool: ToolName,
  request: Request,
  params: Record<string, unknown>,
  handler: () => Promise<Response>,
): Promise<Response> {
  const started = performance.now();
  const auth = await toolAuth(request);
  let response: Response;
  if (auth !== "ok") {
    response = toolJson({ error: "Нэвтрэх эрхгүй: Authorization: Bearer токен алга эсвэл буруу." }, 401);
  } else {
    try {
      response = await handler();
    } catch {
      response = toolJson({ error: "Дотоод алдаа гарлаа." }, 500);
    }
  }
  const body = response.status >= 300 && response.status < 400 ? "" : await response.clone().text();
  const db = getDb();
  const url = new URL(request.url);
  const [row] = await db
    .insert(toolCalls)
    .values({
      at: new Date(),
      tool,
      method: request.method,
      path: url.pathname,
      params: JSON.stringify(params),
      status: response.status,
      durationMs: Math.round(performance.now() - started),
      auth,
      responseBytes: new TextEncoder().encode(body).length,
      responsePreview: body.slice(0, 400) || response.headers.get("location"),
    })
    .returning({ id: toolCalls.id })
    .catch(() => [] as { id: number }[]);
  if (row && row.id % 100 === 0)
    await db
      .delete(toolCalls)
      .where(lt(toolCalls.id, sql`${row.id - KEEP}`))
      .catch(() => undefined);
  return response;
}

export function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
