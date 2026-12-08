/*
 * `pnpm serve`: the production server on this computer without Docker, e.g. behind a
 * Cloudflare quick tunnel (docs/DEPLOY.md → "On your own computer"). Run `pnpm build` first.
 * - Reads .env, so secrets stay out of the command line and the shell history (variables
 *   already set in the shell win).
 * - Keeps the database in .data/local/ beside the checkout: the default path would resolve
 *   inside .next/standalone, which every build replaces. Docker's file:/data/tal.db is
 *   replaced the same way.
 * - Binds 0.0.0.0 (D-016) on PORT, or 3000.
 * - Follows the quick tunnel's address when TUNNEL_METRICS_URL is set (D-065).
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const server = path.join(root, ".next", "standalone", "server.js");
if (!existsSync(server)) {
  console.error("serve: run `pnpm build` first (no .next/standalone/server.js).");
  process.exit(1);
}
const envFile = path.join(root, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);
else console.warn("serve: no .env here — copy .env.example to .env and set LAB_PASSCODE and SESSION_SECRET.");

const env = {
  ...process.env,
  NODE_ENV: "production",
  HOSTNAME: "0.0.0.0",
  PORT: process.env.PORT?.trim() || "3000",
};
const configured = env.DATABASE_URL?.trim();
if (!configured || configured === "file:/data/tal.db") {
  const dir = path.join(root, ".data", "local");
  mkdirSync(dir, { recursive: true });
  env.DATABASE_URL = `file:${path.join(dir, "tal.db")}`;
}
for (const name of ["LAB_PASSCODE", "SESSION_SECRET"])
  if (!env[name]?.trim()) console.warn(`serve: ${name} is not set; /lab and /admin stay locked without it.`);

const database = env.DATABASE_URL.startsWith("file:") ? env.DATABASE_URL.slice(5) : "DATABASE_URL";
const tunnel = env.TUNNEL_METRICS_URL?.trim();
console.info(
  `serve: http://localhost:${env.PORT} · database ${database}` +
    (tunnel ? ` · following the quick tunnel (${tunnel})` : " · links use SITE_URL"),
);

const child = spawn(process.execPath, [server], { stdio: "inherit", env });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
