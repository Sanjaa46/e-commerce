/** The public origin, for absolute links in feeds, OG tags and the sitemap (docs/03 §10). */
export function siteUrl(): string {
  const raw = process.env.SITE_URL?.trim() || `http://localhost:${process.env.PORT ?? 3000}`;
  return raw.replace(/\/+$/, "");
}

export function absoluteUrl(path: string): string {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}
