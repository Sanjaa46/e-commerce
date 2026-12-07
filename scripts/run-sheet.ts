/*
 * Writes docs/runs/2026-12-07-local.md: docs/05 against the local stand-ins (M5). A unit
 * test fails when the file, the playbook or the evidence drift apart.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { parsePlaybook, PLAYBOOK_FILE } from "@/lib/lab/playbook-parse";
import { EVIDENCE } from "./run-sheet/evidence";
import { RUN_DATE, runSheet } from "./run-sheet/sheet";

const sections = parsePlaybook(readFileSync(path.join(process.cwd(), PLAYBOOK_FILE), "utf8"));
const target = path.join(process.cwd(), "docs", "runs", `${RUN_DATE}-local.md`);
mkdirSync(path.dirname(target), { recursive: true });
writeFileSync(target, runSheet(sections, EVIDENCE, RUN_DATE));
console.log(`run-sheet: wrote ${path.relative(process.cwd(), target)}`);
