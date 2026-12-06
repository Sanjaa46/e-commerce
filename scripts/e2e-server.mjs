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
