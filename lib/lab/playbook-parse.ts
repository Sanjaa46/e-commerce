/*
 * docs/05 parsed into sections and rows — no server dependencies, so scripts (the run
 * sheet) and the /lab page share it.
 */

export type PlaybookRow = { id: string; scenario: string; steps: string; expected: string };
export type PlaybookSection = { letter: string; title: string; rows: PlaybookRow[] };

/** Where the playbook lives, from the project root. */
export const PLAYBOOK_FILE = "docs/05-test-playbook.md";

/**
 * `| W-01 | Name | Steps | Expected |` rows under `## A. Title` headings. Each table's
 * header row names its columns (section L has no Steps), so cells are taken by name.
 */
export function parsePlaybook(markdown: string): PlaybookSection[] {
  const sections: PlaybookSection[] = [];
  let columns: string[] = [];
  const split = (line: string) =>
    line
      .replace(/^\|/, "")
      .replace(/\|\s*$/, "")
      .split(" | ")
      .map((c) => c.trim());
  for (const line of markdown.split("\n")) {
    const heading = /^## ([A-Z])\. (.+)$/.exec(line);
    if (heading) {
      sections.push({ letter: heading[1]!, title: heading[2]!.trim(), rows: [] });
      columns = [];
      continue;
    }
    if (/^\| Id \|/.test(line)) {
      columns = split(line).map((c) => c.toLowerCase());
      continue;
    }
    if (!/^\| [A-Z]-\d{2} \|/.test(line) || !sections.length || !columns.length) continue;
    const cells = split(line);
    const cell = (name: string) => {
      const i = columns.indexOf(name);
      return i >= 0 ? (cells[i] ?? "") : "";
    };
    sections
      .at(-1)!
      .rows.push({ id: cell("id"), scenario: cell("scenario"), steps: cell("steps"), expected: cell("expected") });
  }
  return sections.filter((s) => s.rows.length > 0);
}
