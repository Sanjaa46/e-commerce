import { getTranslations } from "next-intl/server";
import { AdminShell } from "@/components/admin/AdminShell";
import { DELIBERATE_MISTAKES, EXPORT_FILES } from "@/lib/admin/exports";

export async function generateMetadata() {
  const t = await getTranslations("admin");
  return { title: t("nav.export") };
}

/** /admin/export — the catalog files for Voicollo's Excel/CSV import and a public Google Sheet (docs/03 §2.1, §2.5). */
export default async function AdminExportPage() {
  const t = await getTranslations("admin");
  return (
    <AdminShell active="export">
      <header className="lab-head">
        <h1 className="t-h1">{t("export.title")}</h1>
        <p className="lab-muted prose-tal">{t("export.body")}</p>
      </header>
      <ul className="lab-feed-list">
        {EXPORT_FILES.map((file) => (
          <li key={file} className="lab-feed">
            <p>
              <a href={`/admin/export/${file}`} className="link t-code" download data-file={file}>
                {file}
              </a>
            </p>
            <p className="t-small">{t(`export.files.${file.replace(/\./g, "_")}`)}</p>
            {file === "tal-with-errors.xlsx" ? (
              <ul className="lab-mini-list">
                {DELIBERATE_MISTAKES.map((m) => (
                  <li key={m.key}>
                    <span className="t-code">{m.sku}</span> · {t(`export.mistakes.${m.key}`)}
                  </li>
                ))}
              </ul>
            ) : null}
            {file === "tal-google-sheet.csv" ? <p className="t-small lab-muted">{t("export.sheetSteps")}</p> : null}
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
