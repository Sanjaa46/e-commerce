import "server-only";
import { desc, eq, like } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { contentOverrides } from "@/lib/db/schema";
import { contentSource, type HELP_TOPICS } from "./content";

/*
 * /lab's content scenarios (docs/03 §6.1, playbook N-03 and N-04): edit the return
 * policy so Voicollo re-reads exactly one page, and retire a help page so it answers
 * 410. Every change is a row in content_override with a fresh updated_at, which the
 * sitemap uses as that page's <lastmod> — a restore is a change too.
 */

export const RETURN_POLICY = { key: "help/butsaalt", topic: "butsaalt", file: "pages/help/butsaalt" } as const;

/**
 * The edit: a return picked up by courier becomes free. That fact lives only in the
 * page's own text — the return-window answers also appear in the FAQ on /help and on
 * this page, so changing those would contradict the page or change two pages.
 */
export const RETURN_POLICY_EDIT = {
  mn: { from: "Төлбөр 5,000₮, бараа гэмтэлтэй бол үнэгүй.", to: "Үнэгүй." },
  en: { from: "5,000₮, free if the item is faulty.", to: "Free of charge." },
} as const;

/** Help topics /lab may retire: those the footer does not link to, so no page-wide dead link appears. */
export const RETIRABLE_TOPICS = [
  "belgiin-kart",
  "gishuunchlel",
] as const satisfies readonly (typeof HELP_TOPICS)[number][];
export type RetirableTopic = (typeof RETIRABLE_TOPICS)[number];

/** The return policy with the edit applied, in both languages. Throws if the copy no longer has the sentence. */
export function editedReturnPolicy(): { mn: string; en: string } {
  const edit = (locale: "mn" | "en") => {
    const source = contentSource(RETURN_POLICY.file, locale);
    const { from, to } = RETURN_POLICY_EDIT[locale];
    if (!source?.includes(from)) throw new Error(`return policy (${locale}) no longer contains the sentence to edit`);
    return source.replace(from, to);
  };
  return { mn: edit("mn"), en: edit("en") };
}

async function upsert(key: string, values: { bodyMn?: string | null; bodyEn?: string | null; retired?: boolean }) {
  const updatedAt = new Date();
  await getDb()
    .insert(contentOverrides)
    .values({
      key,
      bodyMn: values.bodyMn ?? null,
      bodyEn: values.bodyEn ?? null,
      retired: values.retired ?? false,
      updatedAt,
    })
    .onConflictDoUpdate({ target: contentOverrides.key, set: { ...values, updatedAt } });
}

/** Apply (true) or undo (false) the return-policy edit. */
export async function setReturnPolicyEdited(edited: boolean) {
  const text = edited ? editedReturnPolicy() : null;
  await upsert(RETURN_POLICY.key, { bodyMn: text?.mn ?? null, bodyEn: text?.en ?? null });
}

/** Retire (true) or bring back (false) a help page. */
export async function setHelpRetired(topic: RetirableTopic, retired: boolean) {
  await upsert(`help/${topic}`, { retired });
}

export type ContentState = { key: string; overridden: boolean; retired: boolean; updatedAt: Date };

/** Every help page /lab has touched, newest first. */
export async function helpOverrides(): Promise<ContentState[]> {
  const rows = await getDb()
    .select()
    .from(contentOverrides)
    .where(like(contentOverrides.key, "help/%"))
    .orderBy(desc(contentOverrides.updatedAt));
  return rows.map((r) => ({
    key: r.key,
    overridden: Boolean(r.bodyMn || r.bodyEn),
    retired: r.retired,
    updatedAt: r.updatedAt,
  }));
}

export async function contentState(key: string): Promise<ContentState | null> {
  const row = await getDb().select().from(contentOverrides).where(eq(contentOverrides.key, key)).get();
  return row
    ? { key: row.key, overridden: Boolean(row.bodyMn || row.bodyEn), retired: row.retired, updatedAt: row.updatedAt }
    : null;
}

/** What the content scenarios have changed right now, for /lab. */
export async function contentScenarioState(): Promise<{
  returnPolicy: ContentState | null;
  retired: RetirableTopic[];
}> {
  const rows = await helpOverrides();
  const returnPolicy = rows.find((r) => r.key === RETURN_POLICY.key) ?? null;
  const retired = RETIRABLE_TOPICS.filter((topic) => rows.some((r) => r.key === `help/${topic}` && r.retired));
  return { returnPolicy: returnPolicy?.overridden ? returnPolicy : null, retired };
}
