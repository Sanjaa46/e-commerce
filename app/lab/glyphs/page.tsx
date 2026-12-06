import { getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import { LabShell } from "@/components/lab/LabShell";

export async function generateMetadata() {
  const t = await getTranslations("lab.glyphs");
  return { title: t("title") };
}

/*
 * The glyph check (M0): Ө ө Ү ү and ₮ in every face and weight the site uses.
 * e2e/glyphs.spec.ts asks Chrome which font rendered each [data-glyph] node.
 */
const FACES: {
  id: string;
  label: "display" | "displayItalic" | "ui" | "mono";
  stack: string;
  italic?: boolean;
  weights: number[];
}[] = [
  { id: "display", label: "display", stack: "var(--font-display-stack)", weights: [300, 400, 500, 600] },
  {
    id: "display-italic",
    label: "displayItalic",
    stack: "var(--font-display-italic-stack)",
    italic: true,
    weights: [300, 400, 500],
  },
  { id: "ui", label: "ui", stack: "var(--font-ui-stack)", weights: [400, 500, 600] },
  { id: "mono", label: "mono", stack: "var(--font-mono-stack)", weights: [400, 500] },
];

export default async function GlyphsPage() {
  const t = await getTranslations("lab.glyphs");
  return (
    <LabShell active="glyphs">
      <header className="lab-head">
        <h1 className="t-h1">{t("title")}</h1>
        <p className="lab-muted prose-tal">{t("body")}</p>
      </header>
      <div className="glyph-grid">
        {FACES.map((face) => (
          <section key={face.id} className="panel glyph-face" aria-labelledby={`face-${face.id}`}>
            <h2 id={`face-${face.id}`} className="lab-card-title">
              {t(face.label)}
            </h2>
            {face.weights.map((weight) => {
              const style: CSSProperties = {
                fontFamily: face.stack,
                fontWeight: weight,
                fontStyle: face.italic ? "italic" : "normal",
              };
              return (
                <div key={weight} className="glyph-row" data-face={face.id} data-weight={weight}>
                  <span className="glyph-weight t-code">{weight}</span>
                  <p className="glyph-sample" style={style}>
                    <span data-glyph="cyrillic-ext" data-face={face.id} data-weight={weight}>
                      Ө ө Ү ү
                    </span>{" "}
                    <span data-glyph="cyrillic" data-face={face.id} data-weight={weight}>
                      Ё ё Й й
                    </span>{" "}
                    <span data-glyph="tugrik" data-face={face.id} data-weight={weight}>
                      ₮
                    </span>{" "}
                    <span data-glyph="price" data-face={face.id} data-weight={weight}>
                      129,000₮
                    </span>
                  </p>
                  <p className="glyph-text" style={style} lang="mn">
                    {t("sample")}
                  </p>
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </LabShell>
  );
}
