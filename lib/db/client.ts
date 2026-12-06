import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

export type Db = LibSQLDatabase<typeof schema>;

type Holder = { url: string; client: Client; db: Db };
const globalForDb = globalThis as unknown as { __talDb?: Holder };

export function databaseUrl(): string {
  return process.env.DATABASE_URL ?? "file:./.data/tal.db";
}

function ensureDirectory(url: string) {
  if (!url.startsWith("file:")) return;
  const file = url.slice("file:".length);
  if (file === ":memory:") return;
  mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
}

/** One libSQL client per process (a `file:` database, Turso-compatible). */
export function getDb(): Db {
  const url = databaseUrl();
  const existing = globalForDb.__talDb;
  if (existing && existing.url === url) return existing.db;
  ensureDirectory(url);
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN, timeout: 5000 } as Parameters<
    typeof createClient
  >[0]);
  const db = drizzle(client, { schema });
  globalForDb.__talDb = { url, client, db };
  return db;
}

export function getClient(): Client {
  getDb();
  return globalForDb.__talDb!.client;
}

export function closeDb() {
  globalForDb.__talDb?.client.close();
  globalForDb.__talDb = undefined;
}

export { schema };
