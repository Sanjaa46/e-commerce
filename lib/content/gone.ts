import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { contentOverrides } from "@/lib/db/schema";

/*
 * A help page retired from /lab answers 410 Gone (docs/03 §6.1, playbook N-04), so
 * Voicollo drops it after a complete read. The middleware asks here; it runs on the
 * Node.js runtime because the answer lives in SQLite.
 */

const HELP_PAGE = /^\/help\/([a-z0-9-]{1,40})\/?$/;

export async function isRetiredPath(pathname: string): Promise<boolean> {
  const match = HELP_PAGE.exec(pathname);
  if (!match) return false;
  try {
    const row = await getDb()
      .select({ retired: contentOverrides.retired })
      .from(contentOverrides)
      .where(eq(contentOverrides.key, `help/${match[1]}`))
      .get();
    return Boolean(row?.retired);
  } catch {
    return false;
  }
}

const COPY = {
  mn: {
    title: "Хуудас хасагдсан",
    text: "Энэ тусламжийн хуудсыг хассан. Бусад асуултын хариуг тусламжийн төвөөс харна уу.",
    link: "Тусламжийн төв",
  },
  en: {
    title: "This page has been removed",
    text: "This help page is no longer available. The help centre has the answers to other questions.",
    link: "Help centre",
  },
} as const;

/** A small self-contained page in the site's colours (the app's fonts are not loaded here). */
export function goneHtml(locale: "mn" | "en"): string {
  const t = COPY[locale];
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="googlebot" content="noindex">
<title>${t.title} · ТАЛ</title>
<style>
:root{color-scheme:light dark;--felt:#f3ede3;--ink:#1b1a24;--stone:#6b655b;--oyu:#1d6f6c}
@media (prefers-color-scheme:dark){:root{--felt:#15141b;--ink:#f1ebdf;--stone:#a8a296;--oyu:#5dbdb7}}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--felt);color:var(--ink);font:1rem/1.6 system-ui,sans-serif}
main{max-width:34rem;padding:2rem 1.25rem}
.code{font:600 .8rem/1 ui-monospace,monospace;letter-spacing:.12em;color:var(--stone)}
h1{font:500 2rem/1.15 Georgia,serif;margin:.5rem 0 1rem}
a{color:var(--oyu);font-weight:600}
a:focus-visible{outline:2px solid var(--oyu);outline-offset:2px}
</style>
</head>
<body>
<main>
<p class="code">410 · ТАЛ</p>
<h1>${t.title}</h1>
<p>${t.text}</p>
<p><a href="/help">${t.link}</a></p>
</main>
</body>
</html>
`;
}
