import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parsePlaybook, PLAYBOOK_FILE } from "@/lib/lab/playbook-parse";
import { EVIDENCE } from "@/scripts/run-sheet/evidence";
import { RUN_DATE, rowStatus, runSheet } from "@/scripts/run-sheet/sheet";

/*
 * docs/runs/<date>-local.md (M5): every playbook row accounted for, every test it cites
 * still there, and the committed record exactly what the generator writes.
 */
const root = process.cwd();
const sections = parsePlaybook(readFileSync(path.join(root, PLAYBOOK_FILE), "utf8"));
const ids = sections.flatMap((s) => s.rows.map((r) => r.id));

describe("the local playbook run", () => {
  it("has an entry for every row of docs/05, and none for rows that do not exist", () => {
    expect(Object.keys(EVIDENCE).sort()).toEqual([...ids].sort());
  });

  it("cites only tests that exist (a renamed or deleted test breaks this)", () => {
    const scripts = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).scripts as Record<string, string>;
    for (const [id, ev] of Object.entries(EVIDENCE)) {
      for (const ref of ev.site) {
        const [where, title] = ref.split(" › ") as [string, string];
        if (where.startsWith("pnpm ")) {
          expect(scripts[where.slice(5)], `${id}: ${where}`).toBeDefined();
          continue;
        }
        const file = path.join(root, where);
        expect(existsSync(file), `${id}: ${where}`).toBe(true);
        expect(readFileSync(file, "utf8").includes(title), `${id}: «${title}» in ${where}`).toBe(true);
      }
    }
  });

  it("only the storefront's own rows are done without Voicollo; Voicollo-only rows have nothing to cite", () => {
    for (const [id, ev] of Object.entries(EVIDENCE)) {
      if (id.startsWith("S-")) expect(rowStatus(ev), id).toBe("local");
      else expect(ev.live, id).not.toBeNull();
    }
  });

  it("the committed record is what `pnpm run-sheet` writes", () => {
    const committed = readFileSync(path.join(root, "docs", "runs", `${RUN_DATE}-local.md`), "utf8");
    expect(committed).toBe(runSheet(sections, EVIDENCE, RUN_DATE));
  });
});
