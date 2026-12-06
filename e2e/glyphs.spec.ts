import { expect, test } from "@playwright/test";
import { labLogin } from "./helpers";

/*
 * M0 glyph check: Chrome reports which font actually rendered each sample
 * (CSS.getPlatformFontsForNode), so a missing cyrillic-ext subset — Ө ө Ү ү —
 * would show up as a fallback font here.
 */
const EXPECTED: Record<string, RegExp> = {
  display: /Cormorant Garamond/i,
  "display-italic": /Cormorant Garamond/i,
  ui: /Onest/i,
  mono: /IBM Plex Mono/i,
};

test("Ө ө Ү ү and ₮ render in the site's own faces", async ({ page }) => {
  await labLogin(page);
  await page.goto("/lab/glyphs");
  await page.evaluate(() => document.fonts.ready);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const { root } = await cdp.send("DOM.getDocument", { depth: -1 });

  const fontsFor = async (selector: string) => {
    const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector });
    return Promise.all(
      nodeIds.map(async (nodeId) => {
        const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
        return fonts.map((f) => f.familyName);
      }),
    );
  };

  for (const [face, pattern] of Object.entries(EXPECTED)) {
    for (const glyph of ["cyrillic-ext", "cyrillic"]) {
      const perNode = await fontsFor(`[data-glyph="${glyph}"][data-face="${face}"]`);
      expect(perNode.length).toBeGreaterThan(0);
      for (const families of perNode) {
        expect(families.length, `${face} ${glyph}: ${families.join(", ")}`).toBeGreaterThan(0);
        for (const family of families) expect(family, `${face} ${glyph}`).toMatch(pattern);
      }
    }
    // ₮: the face's own glyph where it has one (Cormorant's latin-ext does), otherwise
    // the one-glyph tugrik face (a Manrope subset) — never a system fallback.
    for (const selector of [
      `[data-glyph="tugrik"][data-face="${face}"]`,
      `[data-glyph="price"][data-face="${face}"]`,
    ]) {
      for (const families of await fontsFor(selector)) {
        expect(families.length).toBeGreaterThan(0);
        for (const family of families)
          expect(family, `${face} ${selector}`).toMatch(new RegExp(`${pattern.source}|Manrope`, "i"));
      }
    }
  }
});
