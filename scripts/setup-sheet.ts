/*
 * Writes docs/VOICOLLO-SETUP.md (docs/03 §11) from the fixtures. A unit test fails when
 * the file and the fixtures drift apart: run `pnpm setup-sheet` after changing data/.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { loadFixtures } from "@/lib/fixtures/load";
import { setupSheet } from "@/lib/voicollo/setup-sheet";

const target = path.join(process.cwd(), "docs", "VOICOLLO-SETUP.md");
writeFileSync(target, setupSheet(loadFixtures()));
console.log(`setup-sheet: wrote ${path.relative(process.cwd(), target)}`);
