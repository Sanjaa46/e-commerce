/*
 * After `next build`: complete the standalone server folder, which Next leaves
 * without public/ and .next/static, and make sure the fixtures and migrations the
 * server reads at start-up are there too (docs/01 §7: one Docker image).
 */
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
if (!existsSync(path.join(standalone, "server.js"))) {
  console.error("prepare-standalone: .next/standalone/server.js is missing — run `next build` first.");
  process.exit(1);
}

const copies = [
  ["public", "public"],
  [".next/static", ".next/static"],
  ["data", "data"],
  ["drizzle", "drizzle"],
];
for (const [from, to] of copies) {
  const source = path.join(root, from);
  const target = path.join(standalone, to);
  if (!existsSync(source)) continue;
  rmSync(target, { recursive: true, force: true });
  cpSync(source, target, { recursive: true });
}
// Never ship a development database inside the image.
rmSync(path.join(standalone, ".data"), { recursive: true, force: true });
console.info("prepare-standalone: public, static, data and drizzle copied into .next/standalone");
