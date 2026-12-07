import { seeOther } from "./request";

/*
 * Forms post to route handlers and work without JavaScript (303 redirects). With
 * JavaScript, components/forms/AuthForm.tsx sends the same form with
 * `Accept: application/json` and shows field errors in place, so nothing a visitor
 * typed ever travels in a URL. Either way success ends in a full page load.
 */

export type FieldErrors = Record<string, string>;

export function wantsJson(request: Request): boolean {
  return (request.headers.get("accept") ?? "").includes("application/json");
}

/** Success: JSON `{ ok, next }` for scripts, a 303 to `next` for plain forms. */
export function formOk(request: Request, next: string, headers?: HeadersInit): Response {
  if (wantsJson(request)) {
    const h = new Headers(headers);
    h.set("content-type", "application/json");
    h.set("cache-control", "no-store");
    return new Response(JSON.stringify({ ok: true, next }), { status: 200, headers: h });
  }
  return seeOther(next, { headers });
}

/** Failure: JSON field errors for scripts, a 303 back to the form with error codes only. */
export function formErrors(request: Request, back: string, errors: FieldErrors): Response {
  if (wantsJson(request)) {
    return new Response(JSON.stringify({ ok: false, errors }), {
      status: 422,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  }
  const url = new URL(back, "http://local");
  for (const [field, code] of Object.entries(errors)) url.searchParams.set(`e_${field}`, code);
  return seeOther(`${url.pathname}${url.search}`);
}

/**
 * Too many failed tries (lib/http/rate-limit.ts): 429 with Retry-After for scripts; plain
 * forms go back with the `rate` code, which says when to try again.
 */
export function formRateLimited(request: Request, back: string, retryAfterSeconds: number): Response {
  if (wantsJson(request)) {
    return new Response(JSON.stringify({ ok: false, errors: { form: "rate" } }), {
      status: 429,
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
        "retry-after": String(retryAfterSeconds),
      },
    });
  }
  return formErrors(request, back, { form: "rate" });
}

/** The first problem per field from a zod error; messages that are codes pass through. */
export function zodFieldErrors(error: { issues: { path: PropertyKey[]; message: string }[] }): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    if (!errors[field]) errors[field] = /^[a-z_]{1,40}$/.test(issue.message) ? issue.message : "invalid";
  }
  return errors;
}

/**
 * The request's form, refusing bodies over `limit` bytes however they arrive (declared
 * Content-Length or chunked): `request.formData()` alone would buffer any size. Returns
 * "too_large", or null for a body that is not a form.
 */
export async function cappedFormData(request: Request, limit: number): Promise<FormData | "too_large" | null> {
  if (Number(request.headers.get("content-length") ?? 0) > limit) return "too_large";
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      return "too_large";
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const type = request.headers.get("content-type") ?? "";
  return new Response(body, { headers: { "content-type": type } }).formData().catch(() => null);
}

/** The raw body as text, refusing more than `limit` bytes however it arrives. */
export async function cappedText(request: Request, limit: number): Promise<string | "too_large"> {
  if (Number(request.headers.get("content-length") ?? 0) > limit) return "too_large";
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      return "too_large";
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Error codes from a redirected plain-form submission (`?e_field=code`). */
export function errorsFromParams(params: Record<string, string | string[] | undefined>): FieldErrors {
  const errors: FieldErrors = {};
  for (const [key, value] of Object.entries(params)) {
    if (key.startsWith("e_") && typeof value === "string" && /^[a-z_]{1,40}$/.test(value)) errors[key.slice(2)] = value;
  }
  return errors;
}
