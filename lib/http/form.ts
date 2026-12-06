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

export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Error codes from a redirected plain-form submission (`?e_field=code`). */
export function errorsFromParams(params: Record<string, string | string[] | undefined>): FieldErrors {
  const errors: FieldErrors = {};
  for (const [key, value] of Object.entries(params)) {
    if (key.startsWith("e_") && typeof value === "string" && /^[a-z_]{1,40}$/.test(value)) errors[key.slice(2)] = value;
  }
  return errors;
}
