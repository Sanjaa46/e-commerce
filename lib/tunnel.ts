/*
 * Cloudflare quick tunnel (docs/DEPLOY.md, D-065). `cloudflared tunnel --url …` gets a random
 * https://<words>.trycloudflare.com address each time it starts, and reports it on its metrics
 * server at /quicktunnel as {"hostname":"…"} (an empty hostname for a named tunnel). When
 * TUNNEL_METRICS_URL points at that server, the site asks every so often and uses the reported
 * address for its absolute links (lib/site.ts), so a restarted tunnel needs no SITE_URL edit and
 * no restart of the site. The state lives on globalThis: instrumentation and the route bundles
 * share one process but not one module instance.
 */

const STATE = Symbol.for("tal.quickTunnel");

export type QuickTunnelState = {
  /** The https:// origin cloudflared reported last; null before its first answer or for a named tunnel. */
  origin: string | null;
  /** When cloudflared last answered, and the error of the last failed attempt (null after a success). */
  answeredAt: number | null;
  error: string | null;
};

type Holder = { [STATE]?: QuickTunnelState & { timer?: ReturnType<typeof setTimeout> } };

function holder(): QuickTunnelState & { timer?: ReturnType<typeof setTimeout> } {
  const g = globalThis as Holder;
  g[STATE] ??= { origin: null, answeredAt: null, error: null };
  return g[STATE];
}

/** The quick tunnel's public origin, if this process is watching one that has an address. */
export function quickTunnelOrigin(): string | null {
  return (globalThis as Holder)[STATE]?.origin ?? null;
}

export function quickTunnelState(): QuickTunnelState | null {
  const s = (globalThis as Holder)[STATE];
  return s ? { origin: s.origin, answeredAt: s.answeredAt, error: s.error } : null;
}

const HOSTNAME = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** {"hostname":"abc-def.trycloudflare.com"} → "https://abc-def.trycloudflare.com"; anything else → null. */
export function parseQuickTunnel(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const value = (body as { hostname?: unknown }).hostname;
  if (typeof value !== "string") return null;
  const host = value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
  return HOSTNAME.test(host) ? `https://${host}` : null;
}

/** Asks cloudflared once. Keeps the last known address while cloudflared does not answer. */
export async function checkQuickTunnel(metricsUrl: string, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const s = holder();
  try {
    const response = await fetchImpl(new URL("/quicktunnel", metricsUrl), {
      signal: AbortSignal.timeout(3_000),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const origin = parseQuickTunnel(await response.json());
    if (origin !== s.origin)
      console.info(`quick tunnel: links now use ${origin ?? "SITE_URL (no quick tunnel address)"}`);
    s.origin = origin;
    s.answeredAt = Date.now();
    s.error = null;
    return origin;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (s.error === null) console.warn(`quick tunnel: cloudflared at ${metricsUrl} did not answer (${message})`);
    s.error = message;
    return s.origin;
  }
}

/** Every 5 s until the tunnel has an address, then every 30 s to notice a restart. Once per process. */
export function watchQuickTunnel(metricsUrl: string): void {
  const s = holder();
  if (s.timer) return;
  const tick = async () => {
    const origin = await checkQuickTunnel(metricsUrl);
    s.timer = setTimeout(tick, origin ? 30_000 : 5_000);
    s.timer.unref?.();
  };
  s.timer = setTimeout(tick, 0);
  s.timer.unref?.();
}

/** For tests. */
export function resetQuickTunnel(): void {
  const s = (globalThis as Holder)[STATE];
  if (s?.timer) clearTimeout(s.timer);
  delete (globalThis as Holder)[STATE];
}
