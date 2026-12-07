/*
 * The knowledge assets Voicollo is given (docs/03 §6.2, docs/04 §9), generated from data/
 * and the vendored fonts, deterministically (fixed dates, outlined text):
 *
 *   public/media/docs/tal-une-2026.pdf          the price list
 *   public/media/docs/tal-archilgaa.docx        the care guide
 *   public/media/docs/tal-faq.md                the 40 FAQ answers
 *   public/media/knowledge/size-chart-women.png, size-chart-men.png, care-symbols.png, store-map.png
 *   public/media/brand/tal-mark.png             the widget logo (§1.1)
 *
 * Run by `pnpm media` (and so by `pnpm build`); `--out=<dir>` writes elsewhere.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { loadFixtures } from "@/lib/fixtures/load";
import { buildKnowledge } from "./build";

const out = process.argv.find((a) => a.startsWith("--out="))?.slice(6) ?? path.join(process.cwd(), "public", "media");
const font = (name: string) => new Uint8Array(readFileSync(path.join(process.cwd(), "assets", "fonts", `${name}.ttf`)));

async function main() {
  const started = performance.now();
  const files = await buildKnowledge({
    fixtures: loadFixtures(),
    faq: JSON.parse(readFileSync(path.join(process.cwd(), "data", "faq.json"), "utf8")),
    careMarkdown: {
      mn: readFileSync(path.join(process.cwd(), "data", "pages", "help", "archilgaa.mn.md"), "utf8"),
      en: readFileSync(path.join(process.cwd(), "data", "pages", "help", "archilgaa.en.md"), "utf8"),
    },
    siteUrl: (process.env.SITE_URL ?? "https://shop-test.example.mn").replace(/\/+$/, ""),
    fonts: {
      regular: font("Onest-Regular"),
      semibold: font("Onest-SemiBold"),
      tugrik: font("Manrope-Regular"),
      tugrikSemibold: font("Manrope-SemiBold"),
    },
  });
  for (const file of files) {
    const target = path.join(out, file.path);
    mkdirSync(path.dirname(target), { recursive: true });
    const bytes =
      file.kind === "svg"
        ? await sharp(Buffer.from(file.svg), { density: 72 }).png({ compressionLevel: 9, palette: false }).toBuffer()
        : Buffer.from(file.bytes);
    writeFileSync(target, bytes);
  }
  console.log(`knowledge: ${files.length} files in ${Math.round(performance.now() - started)} ms`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
