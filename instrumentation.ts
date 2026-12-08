export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureDatabase } = await import("./lib/db/bootstrap");
    await ensureDatabase();
    // Behind a Cloudflare quick tunnel (compose.tunnel.yaml): follow its changing address.
    const metrics = process.env.TUNNEL_METRICS_URL?.trim();
    if (metrics) {
      const { watchQuickTunnel } = await import("./lib/tunnel");
      watchQuickTunnel(metrics);
    }
  }
}
