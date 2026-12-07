import "server-only";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { Marked } from "marked";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { contentOverrides } from "@/lib/db/schema";
import { dataDir } from "@/lib/fixtures/load";
import type { Locale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";

/*
 * Help, company and journal pages: Markdown in data/pages and data/articles
 * (docs/04 §8), one file per language. /lab can override a page's text or retire
 * it (docs/03 §6.1) through the content_override table.
 */

export const HELP_TOPICS = [
  "khurgelt",
  "butsaalt",
  "tulbur",
  "khemjee",
  "archilgaa",
  "belgiin-kart",
  "gishuunchlel",
] as const;
export const COMPANY_PAGES = ["about", "contact", "terms", "privacy"] as const;
export type ChartName = "women" | "men" | "kids" | "socks" | "slippers";

export type Segment = { kind: "html"; html: string } | { kind: "chart"; chart: ChartName };

export type Page = {
  key: string;
  title: string;
  description: string;
  meta: Record<string, string>;
  segments: Segment[];
  retired: boolean;
  overridden: boolean;
};

function parse(source: string): { meta: Record<string, string>; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(source);
  if (!match) return { meta: {}, body: source };
  const meta: Record<string, string> = {};
  for (const line of match[1]!.split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: match[2]! };
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function renderer(locale: Locale) {
  const marked = new Marked({ gfm: true, async: false });
  marked.use({
    renderer: {
      // Raw HTML in content (also in /lab overrides) is shown as text, never run.
      html: ({ text }) => escapeHtml(text),
      link: ({ href, text }) => {
        const internal = href.startsWith("/");
        const target = internal ? localeHref(href, locale) : href;
        return `<a href="${escapeHtml(target)}"${internal ? "" : ' rel="noopener"'}>${text}</a>`;
      },
      table: (token) => {
        const head = token.header.map((c) => `<th scope="col">${marked.parseInline(c.text)}</th>`).join("");
        const rows = token.rows
          .map((r) => `<tr>${r.map((c) => `<td>${marked.parseInline(c.text)}</td>`).join("")}</tr>`)
          .join("");
        return `<div class="table-scroll" tabindex="0" role="region" aria-label="${escapeHtml(token.header.map((c) => c.text).join(", "))}"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
      },
    },
  });
  return marked;
}

function segments(body: string, locale: Locale): Segment[] {
  const marked = renderer(locale);
  const out: Segment[] = [];
  for (const part of body.split(/^\{\{size-chart:(\w+)\}\}$/m)) {
    if (["women", "men", "kids", "socks", "slippers"].includes(part))
      out.push({ kind: "chart", chart: part as ChartName });
    else if (part.trim()) out.push({ kind: "html", html: marked.parse(part) as string });
  }
  return out;
}

async function override(key: string) {
  try {
    return (await getDb().select().from(contentOverrides).where(eq(contentOverrides.key, key)).get()) ?? null;
  } catch {
    return null;
  }
}

function file(...parts: string[]) {
  return path.join(dataDir(), ...parts);
}

/** A content file's Markdown source (front matter included), or null. */
export function contentSource(relative: string, locale: Locale): string | null {
  const full = file(`${relative}.${locale}.md`);
  return existsSync(full) ? readFileSync(full, "utf8") : null;
}

async function load(key: string, relative: string, locale: Locale): Promise<Page | null> {
  const source = contentSource(relative, locale);
  if (source === null) return null;
  const original = parse(source);
  const o = await override(key);
  // An override is a whole Markdown file: its front matter (title, description) wins too.
  const text = locale === "en" ? o?.bodyEn : o?.bodyMn;
  const replaced = text ? parse(text) : null;
  const meta = { ...original.meta, ...replaced?.meta };
  return {
    key,
    title: meta.title ?? key,
    description: meta.description ?? "",
    meta,
    segments: segments(replaced ? replaced.body : original.body, locale),
    retired: Boolean(o?.retired),
    overridden: Boolean(replaced),
  };
}

export function helpPage(topic: string, locale: Locale) {
  return (HELP_TOPICS as readonly string[]).includes(topic)
    ? load(`help/${topic}`, `pages/help/${topic}`, locale)
    : Promise.resolve(null);
}

export function companyPage(slug: (typeof COMPANY_PAGES)[number], locale: Locale) {
  return load(slug, `pages/${slug}`, locale);
}

export type ArticleSummary = {
  slug: string;
  title: string;
  description: string;
  date: string;
  cover: string | null;
  minutes: number;
};

export function articleSlugs(): string[] {
  try {
    return [
      ...new Set(
        readdirSync(file("articles"))
          .filter((f) => f.endsWith(".md"))
          .map((f) => f.split(".")[0]!),
      ),
    ];
  } catch {
    return [];
  }
}

export async function articles(locale: Locale): Promise<ArticleSummary[]> {
  const list = await Promise.all(articleSlugs().map((slug) => load(`journal/${slug}`, `articles/${slug}`, locale)));
  return list
    .filter((p): p is Page => Boolean(p && !p.retired))
    .map((p) => ({
      slug: p.key.replace("journal/", ""),
      title: p.title,
      description: p.description,
      date: p.meta.date ?? "",
      cover: p.meta.cover ?? null,
      minutes: Number(p.meta.minutes ?? 3),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function article(slug: string, locale: Locale) {
  return articleSlugs().includes(slug) ? load(`journal/${slug}`, `articles/${slug}`, locale) : Promise.resolve(null);
}

const faqSchema = z.array(
  z.strictObject({
    id: z.string(),
    topic: z.string(),
    q: z.strictObject({ mn: z.string(), en: z.string() }),
    a: z.strictObject({ mn: z.string(), en: z.string() }),
  }),
);
export type FaqEntry = z.infer<typeof faqSchema>[number];

export function faq(): FaqEntry[] {
  return faqSchema.parse(JSON.parse(readFileSync(file("faq.json"), "utf8")));
}
