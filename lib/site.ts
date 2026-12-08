import { quickTunnelOrigin } from "@/lib/tunnel";

export type SiteSource = "tunnel" | "env" | "default";
export type SiteAddress = { url: string; source: SiteSource };

/**
 * The public origin, for absolute links in feeds, OG tags and the sitemap (docs/03 §10):
 * the quick tunnel's address while cloudflared reports one (lib/tunnel.ts; only when
 * TUNNEL_METRICS_URL is set), else SITE_URL, else http://localhost:<PORT>.
 */
export function siteAddress(): SiteAddress {
  const tunnel = quickTunnelOrigin();
  if (tunnel) return { url: tunnel, source: "tunnel" };
  const configured = configuredOrigin(process.env.SITE_URL);
  if (configured) return { url: configured, source: "env" };
  return { url: `http://localhost:${process.env.PORT ?? 3000}`, source: "default" };
}

/** SITE_URL as an origin; a value that is not an http(s) address counts as unset (/lab says so). */
function configuredOrigin(value: string | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

export function siteUrl(): string {
  return siteAddress().url;
}

export function absoluteUrl(path: string): string {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}
