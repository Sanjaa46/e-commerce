import { SizeChart } from "@/components/product/SizeChart";
import type { Segment } from "@/lib/content/content";
import type { Locale } from "@/lib/i18n/config";

/** Markdown from data/ (trusted, raw HTML escaped) with live size-chart blocks. */
export function ContentBody({ segments, locale }: { segments: Segment[]; locale: Locale }) {
  return (
    <div className="prose-tal content-body">
      {segments.map((s, i) =>
        s.kind === "html" ? (
          <div key={i} dangerouslySetInnerHTML={{ __html: s.html }} />
        ) : (
          <SizeChart key={i} chart={s.chart} locale={locale} />
        ),
      )}
    </div>
  );
}
