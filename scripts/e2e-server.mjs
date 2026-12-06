/*
 * Starts the production standalone server for Playwright with a fresh database,
 * the local widget stub and a known lab passcode.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const server = path.join(root, ".next", "standalone", "server.js");
if (!existsSync(server)) {
  console.error("e2e-server: run `pnpm build` first (no .next/standalone/server.js).");
  process.exit(1);
}
const dbDir = path.join(root, ".data", "e2e");
rmSync(dbDir, { recursive: true, force: true });
mkdirSync(dbDir, { recursive: true });

const child = spawn(process.execPath, [server], {
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_ENV: "production",
    PORT: process.env.E2E_PORT ?? "3200",
    // 0.0.0.0, as in Next's Docker guide: a specific address makes the standalone
    // router treat middleware rewrites as external (docs/DECISIONS.md).
    HOSTNAME: "0.0.0.0",
    DATABASE_URL: `file:${path.join(dbDir, "tal.db")}`,
    SITE_URL: `http://localhost:${process.env.E2E_PORT ?? "3200"}`,
    SESSION_SECRET: process.env.SESSION_SECRET ?? "e2e-session-secret-0123456789abcdef-0123",
    LAB_PASSCODE: process.env.E2E_LAB_PASSCODE ?? "tal-lab-e2e",
    VOICOLLO_USE_STUB: "1",
  },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));

// Warm-up: the first request to each route loads its server code and the fixtures,
// which a live server has long since done. Lighthouse waits for "e2e-server: warm"
// (lighthouserc.json) so it measures the steady state, not a cold start.
const base = `http://localhost:${process.env.E2E_PORT ?? "3200"}`;
const WARM = ["/", "/catalog/emegtei", "/product/goviin-noolooran-tsamts", "/search?q=noolooran", "/help", "/cart"];
(async () => {
  for (let i = 0; i < 120; i++) {
    const ok = await fetch(`${base}/api/health`).then(
      (r) => r.ok,
      () => false,
    );
    if (ok) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  for (const path of WARM)
    await fetch(`${base}${path}`).then(
      (r) => r.arrayBuffer(),
      () => null,
    );
  console.log("e2e-server: warm");
})();
