import { z } from "zod";

/** The list parameters Voicollo's connector sends (docs/03 §2.3), validated as WooCommerce does. */
export const listQuery = z.object({
  per_page: z.coerce.number().int().min(1).max(100).default(10),
  page: z.coerce.number().int().min(1).default(1),
  orderby: z.enum(["id", "date", "modified", "title", "slug"]).default("date"),
  order: z.enum(["asc", "desc"]).default("desc"),
  modified_after: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v}Z`)), "invalid date")
    .transform((v) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v}Z`))
    .optional(),
  status: z.enum(["any", "publish", "draft", "pending", "private"]).default("any"),
});

export function parseList(url: URL) {
  const raw = Object.fromEntries([...url.searchParams].filter(([k]) => k in listQuery.shape));
  return listQuery.safeParse(raw);
}

/** WooCommerce's answer to a bad parameter. */
export function invalidParams(issues: { path: PropertyKey[]; message: string }[]) {
  const params = Object.fromEntries(issues.map((i) => [String(i.path[0]), i.message]));
  return {
    code: "rest_invalid_param",
    message: `Invalid parameter(s): ${Object.keys(params).join(", ")}`,
    data: { status: 400, params },
  };
}

/** Paging headers: X-WP-Total, X-WP-TotalPages and Link (next / prev). */
export function pagingHeaders(url: URL, total: number, perPage: number, page: number): Headers {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const headers = new Headers({
    "x-wp-total": String(total),
    "x-wp-totalpages": String(pages),
    "cache-control": "no-store",
  });
  const link = (n: number, rel: string) => {
    const u = new URL(url);
    u.searchParams.set("page", String(n));
    return `<${u.toString()}>; rel="${rel}"`;
  };
  const links = [page > 1 ? link(page - 1, "prev") : null, page < pages ? link(page + 1, "next") : null].filter(
    Boolean,
  );
  if (links.length) headers.set("link", links.join(", "));
  return headers;
}
