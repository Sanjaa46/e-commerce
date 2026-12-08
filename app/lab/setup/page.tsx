import { Marked } from "marked";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { LabShell } from "@/components/lab/LabShell";
import { StatusLights } from "@/components/lab/StatusLights";
import { loadFixtures } from "@/lib/fixtures/load";
import { openedAt } from "@/lib/http/request";
import { addressLight } from "@/lib/lab/status";
import { siteAddress } from "@/lib/site";
import { setupSheet } from "@/lib/voicollo/setup-sheet";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("lab.setup");
  return { title: t("title") };
}

/**
 * The setup sheets as HTML. The page has its own heading and introduction, so the file's
 * title and preamble (about the file itself) are left out; each wide table scrolls inside a
 * focusable, labelled box rather than the page.
 */
function sheetHtml(markdown: string, tableLabel: (n: number) => string): string {
  const body = markdown.slice(markdown.indexOf("\n## ") + 1);
  let n = 0;
  return (new Marked({ gfm: true, async: false }).parse(body) as string)
    .replace(
      /<table>/g,
      () => `<div class="setup-table" role="region" tabindex="0" aria-label="${tableLabel(++n)}"><table>`,
    )
    .replace(/<\/table>/g, "</table></div>");
}

/** /lab/setup — docs/03 §11 with this server's own address in every value (docs/VOICOLLO-SETUP.md). */
export default async function LabSetupPage() {
  const t = await getTranslations("lab.setup");
  const site = siteAddress();
  const html = sheetHtml(setupSheet(loadFixtures(), site.url), (n) => t("table", { n }));
  return (
    <LabShell active="setup">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        <p className="lab-muted prose-tal">{t("intro")}</p>
        <p>
          {t("site")}:{" "}
          <span className="t-code" data-testid="setup-site">
            {site.url}
          </span>
        </p>
        <div data-testid="setup-address">
          <StatusLights lights={[addressLight(site, openedAt(await headers()))]} />
        </div>
      </header>
      <article className="prose-tal setup-sheet" data-testid="setup-sheet" dangerouslySetInnerHTML={{ __html: html }} />
    </LabShell>
  );
}
