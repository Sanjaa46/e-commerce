import { Marked } from "marked";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { toLocale } from "@/lib/i18n/config";
import { playbook, SHORTCUTS, type Shortcut } from "@/lib/lab/playbook";

const marked = new Marked({ gfm: true, async: false });
/** docs/05's cells hold inline Markdown (`code`, **bold**); the document is the repository's own. */
const inline = (text: string) => ({ __html: marked.parseInline(text) as string });

function ShortcutControl({ shortcut, row, locale }: { shortcut: Shortcut; row: string; locale: "mn" | "en" }) {
  if (shortcut.kind === "link") {
    // Files (/media, /feeds) are not app pages: a plain link, not client-side routing.
    return shortcut.href.startsWith("/media/") ? (
      <a href={shortcut.href} className="btn btn-quiet btn-sm">
        {shortcut.label[locale]}
      </a>
    ) : (
      <Link href={shortcut.href} className="btn btn-quiet btn-sm">
        {shortcut.label[locale]}
      </Link>
    );
  }
  return (
    <form action="/api/lab/scenarios" method="post">
      {Object.entries(shortcut.fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="from" value={`/lab/scenarios#${row}`} />
      <button type="submit" className="btn btn-line btn-sm">
        {shortcut.label[locale]}
      </button>
    </form>
  );
}

/** docs/05 as a run sheet: every row, its steps and expectations, and its one-click starting state. */
export async function Playbook() {
  const [t, locale] = await Promise.all([getTranslations("lab.scenarios.playbook"), getLocale()]);
  const lang = toLocale(locale);
  const sections = playbook();
  return (
    <section className="lab-section" id="playbook" aria-labelledby="playbook-title">
      <h2 id="playbook-title" className="t-h3">
        {t("title")}
      </h2>
      <p className="lab-muted prose-tal">{t("intro")}</p>
      {sections.length === 0 ? <p className="lab-muted">{t("none")}</p> : null}
      <div className="playbook">
        {sections.map((section) => {
          const withShortcuts = section.rows.filter((r) => SHORTCUTS[r.id]?.length).length;
          return (
            <details key={section.letter} className="playbook-section" data-testid={`playbook-${section.letter}`}>
              <summary>
                <span className="playbook-letter t-code">{section.letter}</span>
                <span className="playbook-title">{section.title}</span>
                <span className="lab-muted t-small">
                  {t("rows", { n: section.rows.length })} · {t("withShortcuts", { n: withShortcuts })}
                </span>
              </summary>
              <ol className="playbook-rows">
                {section.rows.map((row) => (
                  <li key={row.id} id={row.id} className="playbook-row" data-testid={`row-${row.id}`}>
                    <p className="playbook-name">
                      <span className="t-code">{row.id}</span> <strong dangerouslySetInnerHTML={inline(row.scenario)} />
                    </p>
                    <dl className="playbook-dl">
                      {row.steps ? (
                        <>
                          <dt>{t("steps")}</dt>
                          <dd dangerouslySetInnerHTML={inline(row.steps)} />
                        </>
                      ) : null}
                      <dt>{t("expected")}</dt>
                      <dd dangerouslySetInnerHTML={inline(row.expected)} />
                    </dl>
                    {SHORTCUTS[row.id]?.length ? (
                      <div className="playbook-actions" role="group" aria-label={`${row.id} · ${t("shortcuts")}`}>
                        {SHORTCUTS[row.id]!.map((shortcut, i) => (
                          <ShortcutControl key={i} shortcut={shortcut} row={row.id} locale={lang} />
                        ))}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ol>
            </details>
          );
        })}
      </div>
    </section>
  );
}
