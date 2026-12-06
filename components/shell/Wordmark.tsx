import Link from "next/link";

/** ТАЛ in Cormorant with wide tracking, and the «ТУРШИЛТ» ribbon beside it. */
export function Wordmark({ href, label, tagline }: { href: string; label: string; tagline?: string }) {
  return (
    <Link href={href} className="wordmark" aria-label={label}>
      <span className="wordmark-mark" aria-hidden="true">
        ТАЛ
      </span>
      {tagline ? (
        <span className="wordmark-tag" aria-hidden="true">
          {tagline}
        </span>
      ) : null}
    </Link>
  );
}
