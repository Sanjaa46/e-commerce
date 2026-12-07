import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parsePlaybook, playbook, SHORTCUTS } from "@/lib/lab/playbook";
import { scenarioInput } from "@/lib/lab/scenario-input";

/*
 * /lab's playbook shortcuts (M4): docs/05 read as it stands, and every button the run
 * sheet offers accepted by the scenarios route.
 */
const markdown = readFileSync(path.join(process.cwd(), "docs", "05-test-playbook.md"), "utf8");
const sections = parsePlaybook(markdown);
const rows = sections.flatMap((s) => s.rows);

describe("docs/05 as a run sheet", () => {
  it("reads every section and every row, in order", () => {
    expect(sections.map((s) => s.letter).join("")).toBe("ABCDEFGHIJKL");
    const ids = [...markdown.matchAll(/^\| ([A-Z]-\d{2}) \|/gm)].map((m) => m[1]);
    expect(rows.map((r) => r.id)).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of rows) {
      expect(r.scenario, r.id).not.toBe("");
      expect(r.expected, r.id).not.toBe("");
      // Section L's table has no Steps column; every other row has steps.
      if (!r.id.startsWith("S-")) expect(r.steps, r.id).not.toBe("");
    }
    expect(rows.find((r) => r.id === "S-04")).toEqual({
      id: "S-04",
      scenario: "Cash on delivery",
      steps: "",
      expected: "Only for Ulaanbaatar districts",
    });
    expect(rows.find((r) => r.id === "N-04")).toMatchObject({
      scenario: "Page removed",
      expected: "Page removed from the knowledge",
    });
  });

  it("the server reads the same document", () => {
    expect(playbook()).toEqual(sections);
  });

  it("offers shortcuts only for rows that exist", () => {
    const ids = new Set(rows.map((r) => r.id));
    for (const id of Object.keys(SHORTCUTS)) expect(ids.has(id), id).toBe(true);
  });

  it("every row whose steps start in /lab has a one-click starting state", () => {
    const needsLab = rows.filter((r) => /`\/lab`|\/lab shortcut/.test(r.steps)).map((r) => r.id);
    expect(needsLab).toEqual(expect.arrayContaining(["I-03", "I-04", "P-02", "N-03", "N-04", "X-02"]));
    for (const id of needsLab) {
      if (id === "I-07" || id === "C-11" || id === "T-11") continue; // a page to open, not a state to set
      expect(
        SHORTCUTS[id]?.some((s) => s.kind === "action"),
        id,
      ).toBe(true);
    }
  });

  it("every button is one the scenarios route accepts", () => {
    for (const [id, shortcuts] of Object.entries(SHORTCUTS)) {
      for (const s of shortcuts) {
        if (s.kind === "action")
          expect(scenarioInput.safeParse(s.fields).success, `${id}: ${JSON.stringify(s.fields)}`).toBe(true);
        else expect(s.href, id).toMatch(/^\/(?!\/)/);
      }
    }
  });

  it("the route refuses what no shortcut sends", () => {
    for (const bad of [
      { scenario: "identity", switch: "steal" },
      { scenario: "inject", mode: "drop-tables" },
      { scenario: "identity" },
      { scenario: "unknown" },
    ])
      expect(scenarioInput.safeParse(bad).success).toBe(false);
  });
});
