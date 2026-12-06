/*
 * Database chores for development and the container:
 *   pnpm db:migrate   apply migrations
 *   pnpm db:seed      migrate, then seed if empty
 *   pnpm db:reset     restore the fixtures (keeps /lab settings and logs; --logs clears logs too)
 *   pnpm db:check     validate data/ without touching the database
 */
import { closeDb } from "@/lib/db/client";
import { isSeeded, migrateDatabase } from "@/lib/db/bootstrap";
import { loadFixtures } from "@/lib/fixtures/load";
import { resetDatabase, seedDatabase } from "@/lib/seed/seed";

async function main() {
  const command = process.argv[2];
  const now = new Date();
  switch (command) {
    case "check": {
      const f = loadFixtures();
      console.info(
        `fixtures ok: ${f.products.length} products, ${f.orderable.size} skus, ${f.orders.orders.length} orders`,
      );
      return;
    }
    case "migrate":
      await migrateDatabase();
      console.info("migrated");
      return;
    case "seed": {
      await migrateDatabase();
      if (await isSeeded()) {
        console.info("already seeded; use db:reset to restore the fixtures");
        return;
      }
      console.info("seeded", await seedDatabase({ now }));
      return;
    }
    case "reset": {
      await migrateDatabase();
      console.info("reset", await resetDatabase({ now, clearLogs: process.argv.includes("--logs") }));
      return;
    }
    default:
      console.error("usage: tsx scripts/db.ts check|migrate|seed|reset [--logs]");
      process.exitCode = 2;
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
