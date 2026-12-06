import path from "node:path";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { getClient, getDb } from "./client";
import { products } from "./schema";

const globalForBoot = globalThis as unknown as { __talBoot?: Promise<void> };

export function migrationsFolder() {
  return path.join(process.cwd(), "drizzle");
}

export async function migrateDatabase() {
  const client = getClient();
  await client.execute("PRAGMA journal_mode = WAL");
  await migrate(getDb(), { migrationsFolder: migrationsFolder() });
}

export async function isSeeded(): Promise<boolean> {
  const row = await getDb()
    .select({ n: sql<number>`count(*)` })
    .from(products)
    .get();
  return (row?.n ?? 0) > 0;
}

/** Migrate, and seed on first start. Called once per process from instrumentation. */
export function ensureDatabase(): Promise<void> {
  globalForBoot.__talBoot ??= (async () => {
    await migrateDatabase();
    if (!(await isSeeded())) {
      const { seedDatabase } = await import("@/lib/seed/seed");
      const result = await seedDatabase({ now: new Date() });
      console.info(`[tal] seeded: ${result.products} products, ${result.variants} variants, ${result.orders} orders`);
    }
  })();
  return globalForBoot.__talBoot;
}
