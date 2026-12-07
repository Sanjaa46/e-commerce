import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadFixtures } from "@/lib/fixtures/load";
import { formatMnt } from "@/lib/i18n/format";
import { TOOLS } from "@/lib/tools/catalog";
import { EXAMPLE_SITE, PROACTIVE_RULES, setupSheet } from "@/lib/voicollo/setup-sheet";

/*
 * docs/VOICOLLO-SETUP.md (docs/03 §11): generated from the fixtures, so a tester never
 * types a value from memory. The committed file must be exactly what the fixtures give.
 */
const fixtures = loadFixtures();
const sheet = setupSheet(fixtures);

describe("the Voicollo setup sheets", () => {
  it("docs/VOICOLLO-SETUP.md is what the fixtures give (run `pnpm setup-sheet` after changing data/)", () => {
    expect(readFileSync(path.join(process.cwd(), "docs", "VOICOLLO-SETUP.md"), "utf8")).toBe(sheet);
  });

  it("covers every section of docs/03 §11", () => {
    for (const heading of [
      "## 1. Channel — web widget",
      "### Proactive messages (Идэвхтэй мессеж)",
      "## 2. Catalog",
      "## 3. Orders and delivery",
      "## 4. Bookings",
      "## 5. Knowledge",
      "## 6. Tools",
      "## 7. Webhooks",
      "## 8. API keys",
      "## 9. SMS gateway",
      "## 10. Chat team hours",
    ])
      expect(sheet).toContain(heading);
  });

  it("carries every delivery area, service, staff member and closed day from the fixtures", () => {
    for (const a of fixtures.delivery.areas) {
      expect(sheet).toContain(`| ${a.name} | ${a.type} | ${formatMnt(a.fee_mnt)} |`);
      for (const alias of a.aliases) expect(sheet).toContain(alias);
    }
    for (const s of fixtures.services)
      expect(sheet).toContain(`| ${s.name.mn} | ${s.minutes} | ${formatMnt(s.price_mnt)} |`);
    expect(sheet).toContain("| Сараа | 10:00–13:00, 14:00–19:00 | 11:00–17:00 | off |");
    expect(sheet).toContain("Оюунаа — 2026-12-15");
    for (const c of fixtures.calendar.closed) expect(sheet).toContain(c.date);
  });

  it("has the eight rules, the eight tools and every address with the site's origin", () => {
    expect(PROACTIVE_RULES).toHaveLength(8);
    for (const r of PROACTIVE_RULES) expect(sheet).toContain(`| ${r.id} | ${r.name} |`);
    expect(TOOLS).toHaveLength(8);
    for (const t of TOOLS) expect(sheet).toContain(`\`${t.method} ${EXAMPLE_SITE}/api/tools/v1${t.path}\``);
    for (const p of [
      "/api/voicollo/webhook",
      "/api/mock-sms?to={to}&text={text}",
      "/feeds/products.json",
      "/media/docs/tal-une-2026.pdf",
      "/media/knowledge/store-map.png",
      "/media/brand/tal-mark.png",
    ])
      expect(sheet).toContain(`${EXAMPLE_SITE}${p}`);
  });

  it("uses the running server's address when given one, and never a secret", () => {
    const live = setupSheet(fixtures, "https://tal.example.org/");
    expect(live).toContain("`https://tal.example.org/api/voicollo/webhook`");
    expect(live).not.toContain(EXAMPLE_SITE.replace("https://", "") + "/");
    expect(sheet).not.toMatch(/pk_live_[A-Za-z0-9]|cb_live_[A-Za-z0-9]|whsec_[A-Za-z0-9]/);
  });
});
